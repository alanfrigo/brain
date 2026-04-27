import os

# Set required env vars BEFORE importing src.settings so pydantic validation passes.
os.environ.setdefault("INTERNAL_API_SECRET", "x" * 32)
os.environ.setdefault("VOYAGE_API_KEY", "test")
os.environ.setdefault("OPENROUTER_API_KEY", "test")
os.environ.setdefault("ADMIN_REINDEX_TOKEN", "y" * 16)
