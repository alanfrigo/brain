from fastapi import APIRouter, Depends, Query

from src.security.jwt import verify_internal_jwt
from src.vault.service import get_service

router = APIRouter(
    prefix="",
    tags=["search"],
    dependencies=[Depends(verify_internal_jwt)],
)


@router.get("/search")
async def search(
    q: str = Query(..., min_length=1, max_length=200),
    k: int = Query(default=10, ge=1, le=50),
):
    """BM25-style local search over the vault index."""
    results = get_service().search(q, k=k)
    return {"query": q, "results": results}
