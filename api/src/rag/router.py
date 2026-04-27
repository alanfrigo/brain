"""Chat intent router — decide if a user message needs vault retrieval.

Two-stage classifier:
  1. Cheap heuristic — short greetings, thanks, meta-questions are obvious
     small talk. Returns "direct" without an LLM call.
  2. Fallback to a small fast LLM (settings.router_model) when the heuristic
     is uncertain. Returns "needs_vault" or "direct".

Errors and timeouts default to "needs_vault" so the user never silently
loses RAG context.
"""

from __future__ import annotations

import json
import re
from typing import Literal

import httpx

from src.settings import settings

Intent = Literal["needs_vault", "direct"]


_GREETING_RE = re.compile(
    r"^\s*(oi+|olá|ola|hey+|hi+|hello|yo|e ?aí|eai|salve|tudo bem\??|"
    r"bom dia|boa tarde|boa noite|good (morning|afternoon|evening|night)|"
    r"obrigad[oa]\.?|valeu\.?|thanks?\.?|thank you\.?|thx|ty|"
    r"tchau\.?|bye\.?|adeus\.?|até mais|cya|"
    r"ok\.?|okay\.?|beleza\.?|legal\.?|👍|🙏|❤️)\s*[.!?]*\s*$",
    re.IGNORECASE,
)

_META_RE = re.compile(
    r"^\s*(quem (é|és) (você|tu|vc)|o que (você|tu|vc) (faz|pode fazer|sabe fazer)|"
    r"what (can|do) you do|who are you|what are you|"
    r"como (você|tu|vc) (funciona|trabalha)|how do you work|"
    r"help|ajuda|test|teste)\s*[.!?]*\s*$",
    re.IGNORECASE,
)


def _heuristic(question: str) -> Intent | None:
    """Return a confident classification, or None if the LLM should decide."""
    q = question.strip()
    if not q:
        return "direct"
    if _GREETING_RE.match(q):
        return "direct"
    if _META_RE.match(q):
        return "direct"
    # Single-word non-question that isn't an obvious vault keyword: treat as
    # ambiguous, let the LLM decide.
    return None


_ROUTER_SYSTEM = (
    "Você é um classificador binário. Dado a próxima mensagem do usuário, "
    "responda APENAS com uma palavra: NEEDS_VAULT ou DIRECT.\n\n"
    "NEEDS_VAULT: pergunta factual sobre conteúdo do vault pessoal do usuário, "
    "conceitos que ele estuda, notas, fontes, projetos, decisões, ideias.\n"
    "DIRECT: saudação, agradecimento, despedida, small talk, meta-pergunta sobre "
    "o assistente, pedido de ajuda genérica, comando trivial.\n\n"
    "Responda EXATAMENTE NEEDS_VAULT ou DIRECT, sem pontuação."
)


async def _llm_classify(question: str) -> Intent:
    url = settings.openrouter_base_url.rstrip("/") + "/chat/completions"
    headers = {
        "Authorization": f"Bearer {settings.openrouter_api_key}",
        "Content-Type": "application/json",
        "HTTP-Referer": "https://alan.brain",
        "X-Title": "alan.brain-router",
    }
    payload = {
        "model": settings.router_model,
        "messages": [
            {"role": "system", "content": _ROUTER_SYSTEM},
            {"role": "user", "content": question[:500]},
        ],
        "max_tokens": 4,
        "temperature": 0.0,
        "stream": False,
    }
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(8.0, connect=4.0)) as client:
            resp = await client.post(url, json=payload, headers=headers)
            if resp.status_code != 200:
                return "needs_vault"
            obj = resp.json()
    except (httpx.HTTPError, json.JSONDecodeError, ValueError):
        return "needs_vault"

    choices = obj.get("choices") or []
    if not choices:
        return "needs_vault"
    text = (choices[0].get("message") or {}).get("content") or ""
    if "DIRECT" in text.upper():
        return "direct"
    return "needs_vault"


async def classify_intent(question: str) -> Intent:
    """Classify a chat message as needing vault retrieval or a direct answer."""
    fast = _heuristic(question)
    if fast is not None:
        return fast
    return await _llm_classify(question)
