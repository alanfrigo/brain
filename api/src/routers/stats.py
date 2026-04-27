from fastapi import APIRouter
from pydantic import BaseModel

from src.rag import store
from src.vault.service import get_service

# Deliberately public — aggregate counts only. Used by the pre-auth /signin
# boot animation. NEVER add titles, slugs, content, or links to this response;
# the StatsResponse model below is the contract that pen-test reviewers check.
# See ops/pen-test/checklist.md → "Deliberate public surface".
router = APIRouter(prefix="", tags=["stats"])


class VectorStatus(BaseModel):
    online: bool
    chunks: int
    provider: str


class StatsResponse(BaseModel):
    notes: int
    types: dict[str, int]
    areas: list[str]
    tags: int
    edges: int
    vector: VectorStatus


@router.get("/stats", response_model=StatsResponse)
async def stats() -> StatsResponse:
    base = get_service().stats()
    reachable = await store.is_reachable()
    chunks = await store.chunk_count() if reachable else 0
    return StatsResponse(
        notes=base["notes"],
        types=base["types"],
        areas=base["areas"],
        tags=base["tags"],
        edges=base["edges"],
        vector=VectorStatus(
            online=reachable,
            chunks=chunks,
            provider="chroma" if reachable else "unconfigured",
        ),
    )
