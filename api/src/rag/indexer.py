"""Reindex pipeline: vault docs → chunks → embeddings → Chroma upsert.

Called by /admin/reindex. Idempotent: chunks are keyed by f"{slug}::{idx}",
so re-running upserts in place. Removed slugs are pruned at the end.
"""

from __future__ import annotations

from src.rag import embedder, store
from src.vault.chunker import chunk_document
from src.vault.service import get_service


async def reindex_all() -> dict:
    client = await store.get_client()
    if client is None:
        return {
            "status": "skipped",
            "reason": "chroma client unavailable",
            "chunks": 0,
        }

    svc = get_service()
    svc.reload()

    # Pull every doc and chunk it.
    rows: list[dict] = []
    slugs: set[str] = set()
    for cache in svc._docs.values():  # noqa: SLF001 — internal but stable
        d = cache.doc
        slugs.add(d.slug)
        for ch in chunk_document(d):
            rows.append(
                {
                    "id": ch.id,
                    "slug": ch.slug,
                    "title": ch.title,
                    "type": ch.type,
                    "area": ch.area,
                    "tags": ch.tags,
                    "heading_path": " > ".join(ch.heading_path),
                    "content": ch.text,
                }
            )

    # Embed in batches, attach embeddings to rows.
    texts = [r["content"] for r in rows]
    embeddings = await embedder.embed_batch(texts, input_type="document")
    for r, emb in zip(rows, embeddings, strict=True):
        r["embedding"] = emb

    inserted = await store.upsert_chunks(rows)
    pruned = await store.delete_missing(slugs)

    return {
        "status": "ok",
        "docs": len(slugs),
        "chunks": inserted,
        "pruned_missing": pruned,
    }
