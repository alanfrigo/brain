"""Backlinks index: page slug → list of pages that cite it.

Computed once after vault load; queried per request.
"""

from __future__ import annotations

from collections import defaultdict

from src.vault.loader import Document


def build_backlinks(docs: list[Document]) -> dict[str, list[dict]]:
    """Returns {target_slug: [{slug, title}]}.

    TODO(impl): track citation context (the surrounding sentence) for richer UI.
    """
    by_slug = {d.slug: d for d in docs}
    out: dict[str, list[dict]] = defaultdict(list)
    for d in docs:
        for target in d.links:
            if target == d.slug:
                continue
            if target not in by_slug:
                # Link to a page that doesn't exist yet — record anyway? skip for now.
                continue
            out[target].append({"slug": d.slug, "title": d.title})
    return dict(out)
