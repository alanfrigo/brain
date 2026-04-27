"""Common FastAPI dependencies.

Re-exports the JWT verifier so routers can attach it explicitly when desired,
but the app-level dependency in main.py is the source of truth.
"""

from src.security.jwt import verify_admin_token, verify_internal_jwt

__all__ = ["verify_internal_jwt", "verify_admin_token"]
