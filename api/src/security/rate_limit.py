from slowapi import Limiter
from slowapi.util import get_remote_address

from src.settings import settings

# Per-IP rate limiter. In prod (behind a reverse proxy), forwarded-for is honored.
limiter = Limiter(
    key_func=get_remote_address,
    default_limits=[f"{settings.rate_limit_per_minute}/minute"],
)
