"""Chroma persistent vector store.

Embedded `PersistentClient` writes to settings.chroma_path. No service container,
no managed dependency. The chat path falls back to BM25 when the client cannot
be created (e.g. read-only volume during a sanity check).

Chroma's Python client is sync; we wrap blocking calls with `asyncio.to_thread`
to keep the existing async interface used by routers and the indexer.

List metadata is not supported by Chroma, so `area` and `tags` are stored as
newline-joined strings under `area_csv` / `tags_csv` and split on read.
"""

from __future__ import annotations

import asyncio
from typing import Any

import chromadb
from chromadb.config import Settings as ChromaSettings

from src.settings import settings

COLLECTION = "vault_chunks"
META_SEP = "\n"

_client: chromadb.api.ClientAPI | None = None
_client_lock = asyncio.Lock()


def _open_client() -> chromadb.api.ClientAPI:
    settings.chroma_path.mkdir(parents=True, exist_ok=True)
    return chromadb.PersistentClient(
        path=str(settings.chroma_path),
        settings=ChromaSettings(anonymized_telemetry=False, allow_reset=False),
    )


async def get_client() -> chromadb.api.ClientAPI | None:
    global _client
    if _client is not None:
        return _client
    async with _client_lock:
        if _client is None:
            try:
                _client = await asyncio.to_thread(_open_client)
            except Exception:
                return None
    return _client


async def close_client() -> None:
    global _client
    _client = None  # PersistentClient has no explicit close; drop the ref.


async def _get_collection() -> Any | None:
    client = await get_client()
    if client is None:
        return None
    return await asyncio.to_thread(
        client.get_or_create_collection,
        COLLECTION,
        metadata={"hnsw:space": "cosine"},
    )


async def is_reachable() -> bool:
    coll = await _get_collection()
    return coll is not None


async def chunk_count() -> int:
    coll = await _get_collection()
    if coll is None:
        return 0
    try:
        return int(await asyncio.to_thread(coll.count))
    except Exception:
        return 0


def _pack_meta(r: dict) -> dict:
    return {
        "slug": r["slug"],
        "title": r["title"],
        "type": r["type"],
        "area_csv": META_SEP.join(r.get("area") or []),
        "tags_csv": META_SEP.join(r.get("tags") or []),
        "heading_path": r.get("heading_path", ""),
    }


async def upsert_chunks(rows: list[dict]) -> int:
    """Bulk upsert chunks. Each row needs:
    id, slug, title, type, area (list[str]), tags (list[str]),
    heading_path (str), content (str), embedding (list[float]).
    """
    coll = await _get_collection()
    if coll is None:
        raise RuntimeError("chroma client unavailable")
    if not rows:
        return 0
    ids = [r["id"] for r in rows]
    embeddings = [r["embedding"] for r in rows]
    documents = [r["content"] for r in rows]
    metadatas = [_pack_meta(r) for r in rows]
    await asyncio.to_thread(
        coll.upsert,
        ids=ids,
        embeddings=embeddings,
        documents=documents,
        metadatas=metadatas,
    )
    return len(rows)


async def delete_missing(known_slugs: set[str]) -> int:
    """Drop chunks for slugs no longer in the vault."""
    coll = await _get_collection()
    if coll is None:
        return 0
    existing = await asyncio.to_thread(coll.get, include=["metadatas"])
    ids = existing.get("ids") or []
    metas = existing.get("metadatas") or []
    drop_ids = [
        cid for cid, m in zip(ids, metas, strict=True) if (m or {}).get("slug") not in known_slugs
    ]
    if not drop_ids:
        return 0
    await asyncio.to_thread(coll.delete, ids=drop_ids)
    return len(drop_ids)


async def vector_search(query_embedding: list[float], k: int = 8) -> list[dict[str, Any]]:
    """Pure cosine search over Chroma. BM25 blending happens in retriever.py."""
    coll = await _get_collection()
    if coll is None:
        return []
    res = await asyncio.to_thread(
        coll.query,
        query_embeddings=[query_embedding],
        n_results=k,
        include=["metadatas", "documents", "distances"],
    )
    ids = (res.get("ids") or [[]])[0]
    docs = (res.get("documents") or [[]])[0]
    metas = (res.get("metadatas") or [[]])[0]
    dists = (res.get("distances") or [[]])[0]
    out: list[dict[str, Any]] = []
    for cid, doc, meta, dist in zip(ids, docs, metas, dists, strict=True):
        meta = meta or {}
        # Cosine distance ∈ [0, 2]; map to similarity ∈ [-1, 1] via 1 - distance.
        score = 1.0 - float(dist)
        out.append(
            {
                "id": cid,
                "slug": meta.get("slug", ""),
                "title": meta.get("title", ""),
                "type": meta.get("type", ""),
                "heading_path": meta.get("heading_path", ""),
                "content": doc or "",
                "score": score,
            }
        )
    return out
