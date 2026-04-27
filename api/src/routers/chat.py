"""Chat router — grounded LLM call via OpenRouter, streamed as SSE.

Retrieval goes through `rag.retriever.retrieve()`, which prefers hybrid
(Chroma cosine + in-memory BM25, fused via RRF) and transparently falls
back to BM25-only when the Chroma client cannot be opened.

Intent routing: every incoming message is classified by `rag.router.classify_intent`.
Small talk / greetings / meta-questions skip retrieval entirely and get a
free-form direct answer; substantive questions go through the grounded RAG path.
"""

from __future__ import annotations

import json
from collections.abc import AsyncIterator

import httpx
from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from starlette.responses import StreamingResponse

from src.rag.retriever import retrieve
from src.rag.router import classify_intent
from src.security.jwt import verify_internal_jwt
from src.settings import settings

router = APIRouter(
    prefix="",
    tags=["chat"],
    dependencies=[Depends(verify_internal_jwt)],
)

GROUNDED_SYSTEM_PROMPT = (
    "Você é o BRAIN, assistente do alan-brain. Responda em português, baseado "
    "APENAS no contexto fornecido (notas do vault). Se a resposta não estiver "
    "no contexto, diga \"Não encontrei isso na minha base.\" e sugira uma "
    "busca relacionada. Cite as páginas usadas no formato [[Título]] (mesma "
    "sintaxe de wikilink do vault). Seja conciso, direto e técnico."
)

DIRECT_SYSTEM_PROMPT = (
    "Você é o BRAIN, assistente do alan-brain. A mensagem atual é small talk, "
    "saudação, agradecimento ou pergunta genérica que NÃO precisa do vault. "
    "Responda em português, curto e amigável. Se a conversa pedir conteúdo do "
    "vault, sugira reformular a pergunta para que você possa buscar e citar fontes."
)


class ChatMessage(BaseModel):
    role: str
    content: str


class ChatRequest(BaseModel):
    q: str = Field(..., min_length=1, max_length=2000)
    history: list[ChatMessage] = Field(default_factory=list)
    k: int = Field(default=6, ge=1, le=12)


def _format_context(results: list[dict]) -> str:
    parts: list[str] = []
    for r in results:
        title = r.get("title", "?")
        body = r.get("content", r.get("snippet", ""))
        parts.append(f"### [[{title}]]\n{body}")
    return "\n\n---\n\n".join(parts)


def _sse(event: dict) -> bytes:
    return ("data: " + json.dumps(event, ensure_ascii=False) + "\n\n").encode("utf-8")


async def _stream_llm(messages: list[dict]) -> AsyncIterator[bytes]:
    """Stream OpenRouter chat completions as SSE delta/error events."""
    url = settings.openrouter_base_url.rstrip("/") + "/chat/completions"
    headers = {
        "Authorization": f"Bearer {settings.openrouter_api_key}",
        "Content-Type": "application/json",
        "HTTP-Referer": "https://alan.brain",
        "X-Title": "alan.brain",
    }
    payload = {
        "model": settings.llm_model,
        "messages": messages,
        "stream": True,
        "temperature": 0.2,
    }

    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(60.0, connect=10.0)) as client:
            async with client.stream("POST", url, json=payload, headers=headers) as resp:
                if resp.status_code != 200:
                    err_body = await resp.aread()
                    yield _sse(
                        {
                            "type": "error",
                            "status": resp.status_code,
                            "detail": err_body.decode("utf-8", errors="replace")[:400],
                        }
                    )
                    return
                async for line in resp.aiter_lines():
                    if not line:
                        continue
                    if not line.startswith("data:"):
                        continue
                    data = line[5:].strip()
                    if data == "[DONE]":
                        break
                    try:
                        obj = json.loads(data)
                    except json.JSONDecodeError:
                        continue
                    choices = obj.get("choices") or []
                    if not choices:
                        continue
                    delta = choices[0].get("delta") or {}
                    text = delta.get("content")
                    if text:
                        yield _sse({"type": "delta", "text": text})
    except httpx.HTTPError as e:
        yield _sse({"type": "error", "detail": f"upstream: {e!s}"})


def _history_messages(history: list[ChatMessage]) -> list[dict]:
    return [{"role": m.role, "content": m.content} for m in history[-6:]]


async def _stream_completion(
    question: str, history: list[ChatMessage], k: int
) -> AsyncIterator[bytes]:
    intent = await classify_intent(question)

    if intent == "direct":
        yield _sse(
            {"type": "status", "stage": "direct", "label": "answering directly"}
        )
        messages = [{"role": "system", "content": DIRECT_SYSTEM_PROMPT}]
        messages.extend(_history_messages(history))
        messages.append({"role": "user", "content": question})
        async for chunk in _stream_llm(messages):
            yield chunk
        yield _sse({"type": "done"})
        return

    yield _sse({"type": "status", "stage": "retrieve", "label": "querying vault"})
    docs = await retrieve(question, k=k, alpha=0.7)
    citations = [
        {"slug": d["slug"], "title": d["title"], "source": d.get("source", "bm25")}
        for d in docs
    ]
    yield _sse({"type": "citations", "citations": citations})

    if not docs:
        yield _sse(
            {
                "type": "delta",
                "text": (
                    "Não encontrei isso na minha base. Tenta refrasear ou "
                    "abrir o Graph para explorar conexões."
                ),
            }
        )
        yield _sse({"type": "done"})
        return

    context = _format_context(docs)
    messages = [{"role": "system", "content": GROUNDED_SYSTEM_PROMPT}]
    messages.extend(_history_messages(history))
    messages.append(
        {
            "role": "user",
            "content": f"Contexto:\n{context}\n\nPergunta: {question}",
        }
    )

    async for chunk in _stream_llm(messages):
        yield chunk

    yield _sse({"type": "done"})


@router.post("/chat")
async def chat(req: ChatRequest):
    """Stream a RAG-grounded answer as SSE."""
    return StreamingResponse(
        _stream_completion(req.q, req.history, req.k),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache, no-transform"},
    )
