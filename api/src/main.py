from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from starlette.responses import JSONResponse

from src.routers import admin, chat, pages, search, stats
from src.security.rate_limit import limiter
from src.settings import settings


def create_app() -> FastAPI:
    # Auth is attached to each protected router individually (search/chat/pages
    # require an internal HS256 JWT; admin requires its own header token).
    # The /stats and /healthz routes are intentionally unauth — used pre-auth
    # by the login screen and by Docker healthchecks respectively.
    app = FastAPI(title="alan-brain api", version="0.1.0")

    app.state.limiter = limiter
    app.add_middleware(SlowAPIMiddleware)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins_list,
        allow_credentials=False,
        allow_methods=["GET", "POST"],
        allow_headers=["Authorization", "Content-Type"],
    )

    @app.exception_handler(RateLimitExceeded)
    async def rate_limit_handler(_request, exc):  # noqa: ANN001
        return JSONResponse(status_code=429, content={"error": "rate_limited", "detail": str(exc)})

    # Health check (unauth) — Docker healthcheck. Internal network only,
    # never reachable from public internet (api service not published).
    @app.get("/healthz")
    async def healthz():
        return {"status": "ok"}

    app.include_router(search.router)
    app.include_router(chat.router)
    app.include_router(pages.router)
    app.include_router(admin.router)
    app.include_router(stats.router)

    @app.on_event("startup")
    async def _warm_vault() -> None:
        # Load the vault eagerly so the first request isn't slow and any
        # config errors surface at boot.
        from src.vault.service import get_service

        get_service().ensure_loaded()

    return app


app = create_app()
