from pathlib import Path

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    internal_api_secret: SecretStr = Field(..., min_length=32)
    vault_path: Path = Path("/vault")

    # Embedded Chroma persistent store. Created on first use. Mounted as a
    # Docker volume in compose so the index survives container restarts.
    chroma_path: Path = Path("/data/chroma")

    voyage_api_key: str
    openrouter_api_key: str
    openrouter_base_url: str = "https://openrouter.ai/api/v1"
    llm_model: str = "anthropic/claude-sonnet-4"
    # Small fast model used by the chat intent classifier (needs_vault vs direct).
    router_model: str = "anthropic/claude-haiku-4.5"

    admin_reindex_token: SecretStr = Field(..., min_length=16)
    allowed_origins: str = "http://web:3000"
    rate_limit_per_minute: int = 60

    @property
    def allowed_origins_list(self) -> list[str]:
        return [o.strip() for o in self.allowed_origins.split(",") if o.strip()]


settings = Settings()
