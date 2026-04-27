"""Hybrid retriever: Chroma vector cosine + in-memory BM25, fused via RRF.

`retrieve()` is the single entry point used by chat. It runs both retrievers
when Chroma is available and merges the rankings with Reciprocal Rank Fusion.
If Chroma is offline or errors, it falls back to BM25-only.
"""

from __future__ import annotations

from collections import OrderedDict
from typing import Any

from src.rag import embedder, store
from src.vault.service import get_service

RRF_K = 60


def _rrf_merge(
    vec_hits: list[dict[str, Any]],
    bm25_hits: list[dict[str, Any]],
    k: int,
    alpha: float,
) -> list[dict[str, Any]]:
    """Reciprocal Rank Fusion. `alpha` weights the vector list; (1-alpha) the BM25 list."""
    scores: dict[str, float] = {}
    payload: dict[str, dict[str, Any]] = {}

    for rank, hit in enumerate(vec_hits):
        slug = hit["slug"]
        if not slug:
            continue
        scores[slug] = scores.get(slug, 0.0) + alpha * (1.0 / (RRF_K + rank + 1))
        payload.setdefault(slug, hit)

    for rank, hit in enumerate(bm25_hits):
        slug = hit["slug"]
        if not slug:
            continue
        scores[slug] = scores.get(slug, 0.0) + (1.0 - alpha) * (1.0 / (RRF_K + rank + 1))
        # Prefer richer chunk content from the vector list when available.
        payload.setdefault(slug, hit)

    ordered = sorted(scores.items(), key=lambda kv: kv[1], reverse=True)
    out: list[dict[str, Any]] = []
    for slug, score in ordered[:k]:
        base = payload[slug]
        out.append(
            {
                "slug": slug,
                "title": base.get("title", ""),
                "type": base.get("type", ""),
                "content": base.get("content", base.get("snippet", "")),
                "score": round(score, 6),
                "source": "hybrid",
            }
        )
    return out


async def retrieve(query: str, k: int = 8, alpha: float = 0.7) -> list[dict[str, Any]]:
    """Returns top-k unique slugs with `{slug, title, type, content, score, source}`.

    `source` is "hybrid" when the vector path was used, "bm25" otherwise.
    `content` is the chunk text (or full doc text on fallback) for use in the
    chat prompt.
    """
    client = await store.get_client()
    if client is not None:
        try:
            q_vec = await embedder.embed_query(query)
            vec_hits = await store.vector_search(q_vec, k=k * 2)
            # Collapse multiple chunks of the same slug — keep the best-ranked.
            seen: OrderedDict[str, dict[str, Any]] = OrderedDict()
            for h in vec_hits:
                slug = h["slug"]
                if slug and slug not in seen:
                    seen[slug] = h
            vec_unique = list(seen.values())

            svc = get_service()
            bm25_raw = svc.search_docs(query, k=k * 2)
            bm25_hits = [
                {
                    "slug": r["slug"],
                    "title": r["title"],
                    "type": r["type"],
                    "content": r.get("content", r.get("snippet", "")),
                    "score": r.get("score", 0.0),
                }
                for r in bm25_raw
            ]

            merged = _rrf_merge(vec_unique, bm25_hits, k=k, alpha=alpha)
            if merged:
                return merged
        except Exception:
            # Vector path failed → fall through to BM25.
            pass

    # BM25 fallback over the in-memory index.
    svc = get_service()
    raw = svc.search_docs(query, k=k)
    return [
        {
            "slug": r["slug"],
            "title": r["title"],
            "type": r["type"],
            "content": r.get("content", r.get("snippet", "")),
            "score": r.get("score", 0.0),
            "source": "bm25",
        }
        for r in raw
    ]
