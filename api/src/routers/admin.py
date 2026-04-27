from fastapi import APIRouter, Depends

from src.rag.indexer import reindex_all
from src.security.jwt import verify_admin_token

# Admin router uses the X-Admin-Token header instead of the user JWT.
# vault-syncer cron POSTs here after `git pull` lands new content.
router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(verify_admin_token)])


@router.post("/reindex")
async def reindex():
    """Re-load vault, chunk every doc, embed via Voyage, upsert into Chroma."""
    return await reindex_all()
