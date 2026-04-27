from fastapi import APIRouter, Depends, HTTPException

from src.security.jwt import verify_internal_jwt
from src.vault.service import get_service

router = APIRouter(
    prefix="",
    tags=["pages"],
    dependencies=[Depends(verify_internal_jwt)],
)


@router.get("/pages")
async def list_pages():
    """Return the vault index (slug, title, type, area, tags, excerpt, links)."""
    return get_service().get_index()


@router.get("/page/{path:path}")
async def get_page(path: str):
    """Return one page (frontmatter + content + backlinks)."""
    page = get_service().get_page(path)
    if page is None:
        raise HTTPException(status_code=404, detail="not_found")
    return page


@router.get("/tags")
async def list_tags():
    """Return tag → list-of-slugs."""
    return get_service().get_tags()
