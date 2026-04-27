"""Walk the vault directory, parse frontmatter, extract wikilinks.

Output: list of Document instances with metadata for retrieval.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path
from typing import Iterable

import frontmatter

WIKILINK_RE = re.compile(r"\[\[([^\]]+)\]\]")

# Top-level dirs included in the in-app index. `raw/` is excluded — it
# holds long clipped articles and would dominate the graph; surface
# those via search-only paths if needed later.
DEFAULT_INCLUDE_DIRS = ("wiki", "notes")

# Frontmatter `type` values that should be normalised before reaching the
# index (the UI styles type pills off concept|entity|area|daily|source).
TYPE_ALIASES = {
    "daily-notes": "daily",
    "daily-note": "daily",
    "note": "daily",
}


@dataclass
class Document:
    slug: str
    title: str
    type: str
    area: list[str]
    tags: list[str]
    sources: int
    created: str
    updated: str
    path: str  # relative to vault root
    content: str
    links: list[str] = field(default_factory=list)


def slugify(s: str) -> str:
    s = unicodedata.normalize("NFD", s)
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    s = s.lower()
    s = re.sub(r"[^a-z0-9]+", "-", s)
    return s.strip("-")


def _path_to_slug(rel_path: Path) -> str:
    # Drop .md, slugify each segment, rejoin.
    parts = list(rel_path.with_suffix("").parts)
    return "/".join(slugify(p) for p in parts)


def load_documents(
    vault_path: Path,
    include_dirs: Iterable[str] = DEFAULT_INCLUDE_DIRS,
) -> list[Document]:
    """Load all .md files under the included top-level directories.

    TODO(impl):
      - Resolve [[wikilink]] titles to actual slugs (currently slugifies the link text).
      - Handle aliases / case-insensitive matching against the index.
      - Cache by file mtime + content hash.
    """
    docs: list[Document] = []
    for top in include_dirs:
        root = vault_path / top
        if not root.is_dir():
            continue
        for p in root.rglob("*.md"):
            rel = p.relative_to(vault_path)
            try:
                fm = frontmatter.load(p)
            except Exception:  # noqa: BLE001
                continue

            meta = fm.metadata or {}
            content = fm.content
            links = [WIKILINK_RE.sub(lambda m: m.group(1), m.group(0)) for m in WIKILINK_RE.finditer(content)]
            link_slugs = sorted({slugify(t) for t in links})

            raw_type = str(meta.get("type") or "")
            if not raw_type:
                # Infer from path: wiki/concepts/X → concept, wiki/areas/X → area, notes/X → daily
                rel_parts = rel.parts
                if len(rel_parts) >= 2 and rel_parts[0] == "wiki":
                    raw_type = rel_parts[1].rstrip("s")  # concepts → concept
                elif rel_parts and rel_parts[0] == "notes":
                    raw_type = "daily"
                else:
                    raw_type = top
            note_type = TYPE_ALIASES.get(raw_type, raw_type)

            # `notes/2026-04-19.md` has no `title` frontmatter → use date stem.
            title = str(meta.get("title") or p.stem)

            # `notes/` files use a `date` field instead of `updated`/`created`.
            updated = str(meta.get("updated") or meta.get("date") or "")
            created = str(meta.get("created") or meta.get("date") or "")

            docs.append(
                Document(
                    slug=_path_to_slug(rel),
                    title=title,
                    type=note_type,
                    area=[str(a) for a in (meta.get("area") or [])],
                    tags=[str(t) for t in (meta.get("tags") or [])],
                    sources=int(meta.get("sources") or 0),
                    created=created,
                    updated=updated,
                    path=str(rel),
                    content=content,
                    links=link_slugs,
                )
            )
    return docs
