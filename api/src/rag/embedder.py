"""Voyage AI embeddings — direct SDK, no langchain wrapper.

voyage-3: 1024 dim, multilingual, strong on Portuguese.
Use input_type="document" when embedding the corpus, "query" for retrieval.

Batch size is conservative to fit the free-tier TPM cap (10K tokens/min when
no payment method is on file). On 429 we back off until the rolling window
clears; on any other transient error we retry a couple of times.
"""

from __future__ import annotations

import asyncio
from typing import Literal

import voyageai
from voyageai.error import RateLimitError

from src.settings import settings

MODEL = "voyage-3"
DIM = 1024
# Keep batches small enough that one request stays under the free-tier 10K TPM
# rolling window even on long chunks.
BATCH = 16


def _client() -> voyageai.AsyncClient:
    return voyageai.AsyncClient(api_key=settings.voyage_api_key)


async def embed_batch(
    texts: list[str],
    input_type: Literal["document", "query"] = "document",
) -> list[list[float]]:
    """Batch-embed texts. Splits into BATCH-sized chunks to respect API limits."""
    if not texts:
        return []
    client = _client()
    out: list[list[float]] = []
    for i in range(0, len(texts), BATCH):
        chunk = texts[i : i + BATCH]
        wait = 25.0  # ≥ rolling-window length for free tier (3 RPM / 10K TPM)
        for attempt in range(10):
            try:
                resp = await client.embed(chunk, model=MODEL, input_type=input_type)
                out.extend(resp.embeddings)
                break
            except RateLimitError:
                if attempt == 9:
                    raise
                await asyncio.sleep(wait)
                wait = min(wait * 1.3, 90.0)
            except Exception:
                if attempt == 9:
                    raise
                await asyncio.sleep(1.5)
    return out


async def embed_query(text: str) -> list[float]:
    embeds = await embed_batch([text], input_type="query")
    return embeds[0]
