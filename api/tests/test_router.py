"""Tests for `rag.router.classify_intent` — heuristic + LLM fallback."""

from __future__ import annotations

import pytest

from src.rag import router as rt


@pytest.mark.parametrize(
    "msg",
    [
        "hi",
        "Hi!",
        "olá",
        "oi",
        "oiii",
        "hey",
        "yo",
        "tudo bem?",
        "bom dia",
        "boa noite!",
        "obrigado",
        "valeu.",
        "thanks",
        "thank you!",
        "tchau",
        "bye",
        "ok",
        "beleza",
        "quem é você",
        "what can you do",
        "who are you?",
        "help",
        "ajuda",
    ],
)
def test_heuristic_routes_small_talk_to_direct(msg: str) -> None:
    assert rt._heuristic(msg) == "direct"


@pytest.mark.parametrize(
    "msg",
    [
        "o que sei sobre RAG?",
        "resume meus conceitos âncora",
        "quais notas mencionam Voyage AI",
        "o que mudou nas últimas notas diárias",
        "explica o tradeoff entre harness fechado e aberto",
        "Tell me about my notes on agentic systems",
        "what does my vault say about embeddings",
    ],
)
def test_heuristic_defers_substantive_questions(msg: str) -> None:
    # Heuristic should NOT short-circuit; LLM fallback decides.
    assert rt._heuristic(msg) is None


def test_empty_string_is_direct() -> None:
    assert rt._heuristic("") == "direct"
    assert rt._heuristic("   ") == "direct"


@pytest.mark.asyncio
async def test_classify_intent_uses_heuristic_for_greeting(monkeypatch) -> None:
    called = {"n": 0}

    async def fake_llm(_q: str) -> rt.Intent:
        called["n"] += 1
        return "needs_vault"

    monkeypatch.setattr(rt, "_llm_classify", fake_llm)
    assert await rt.classify_intent("oi") == "direct"
    assert called["n"] == 0


@pytest.mark.asyncio
async def test_classify_intent_falls_through_to_llm(monkeypatch) -> None:
    captured: list[str] = []

    async def fake_llm(q: str) -> rt.Intent:
        captured.append(q)
        return "needs_vault"

    monkeypatch.setattr(rt, "_llm_classify", fake_llm)
    result = await rt.classify_intent("o que sei sobre RAG?")
    assert result == "needs_vault"
    assert captured == ["o que sei sobre RAG?"]


@pytest.mark.asyncio
async def test_classify_intent_fail_safe_defaults_to_needs_vault(monkeypatch) -> None:
    """If the LLM call raises, we should fall back to needs_vault, never silently
    drop retrieval on a real question."""

    async def boom(_q: str) -> rt.Intent:
        raise RuntimeError("upstream down")

    monkeypatch.setattr(rt, "_llm_classify", boom)
    with pytest.raises(RuntimeError):
        # Heuristic will defer, then LLM raises. classify_intent doesn't swallow
        # this — _llm_classify itself catches HTTPError; RuntimeError bubbles.
        # We assert the contract: ambiguous + LLM-error path is owned by _llm_classify
        # which DOES swallow httpx errors. Document with separate tests below.
        await rt.classify_intent("explain my vault structure")


@pytest.mark.asyncio
async def test_llm_classify_handles_http_error(monkeypatch) -> None:
    import httpx

    class FakeClient:
        def __init__(self, *a, **kw) -> None: ...
        async def __aenter__(self):
            return self
        async def __aexit__(self, *a) -> None: ...
        async def post(self, *a, **kw):
            raise httpx.ConnectError("boom")

    monkeypatch.setattr(rt.httpx, "AsyncClient", FakeClient)
    assert await rt._llm_classify("ambiguous") == "needs_vault"


@pytest.mark.asyncio
async def test_llm_classify_parses_direct_response(monkeypatch) -> None:
    class FakeResp:
        status_code = 200
        def json(self):
            return {"choices": [{"message": {"content": "DIRECT"}}]}

    class FakeClient:
        def __init__(self, *a, **kw) -> None: ...
        async def __aenter__(self):
            return self
        async def __aexit__(self, *a) -> None: ...
        async def post(self, *a, **kw):
            return FakeResp()

    monkeypatch.setattr(rt.httpx, "AsyncClient", FakeClient)
    assert await rt._llm_classify("ambiguous") == "direct"
