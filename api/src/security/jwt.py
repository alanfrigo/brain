import jwt
from fastapi import Header, HTTPException, status

from src.settings import settings

ISSUER = "brain-web"
AUDIENCE = "brain-api"


def verify_internal_jwt(authorization: str | None = Header(default=None)) -> dict:
    """FastAPI dependency. Validates the HS256 JWT signed by the Next.js side.

    Applied at app level so EVERY route is protected by default. Routes that
    need to bypass auth (none currently) must opt out explicitly.
    """
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="missing_token")

    token = authorization.split(" ", 1)[1].strip()
    try:
        payload = jwt.decode(
            token,
            settings.internal_api_secret.get_secret_value(),
            algorithms=["HS256"],
            issuer=ISSUER,
            audience=AUDIENCE,
        )
    except jwt.ExpiredSignatureError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="token_expired") from e
    except jwt.InvalidTokenError as e:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="invalid_token") from e
    return payload


def verify_admin_token(x_admin_token: str | None = Header(default=None)) -> None:
    """Separate admin token. Used by vault-syncer for /admin/reindex.
    Constant-time comparison to mitigate timing attacks.
    """
    import hmac

    if not x_admin_token or not hmac.compare_digest(
        x_admin_token, settings.admin_reindex_token.get_secret_value()
    ):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="invalid_admin_token")
