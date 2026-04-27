"""In-memory vault service.

Loads all docs from VAULT_PATH on first access, builds indexes (by-slug,
title-to-slug, backlinks, tags), and exposes the read paths used by the
HTTP routers.

The service is intentionally simple: load once, keep in memory, recompute
on /admin/reindex. No file watcher, no cache eviction. The vault has ~tens
of MB of markdown, so this fits comfortably.
"""

from __future__ import annotations

import math
import re
import threading
from collections import Counter, defaultdict
from dataclasses import dataclass
from pathlib import Path

from src.settings import settings
from src.vault.graph import build_backlinks
from src.vault.loader import Document, WIKILINK_RE, load_documents, slugify

EXCERPT_MAX_CHARS = 220
WORD_RE = re.compile(r"[A-Za-z0-9_\-]{2,}")


@dataclass
class IndexEntry:
    slug: str
    title: str
    type: str
    area: list[str]
    tags: list[str]
    sources: int
    updated: str
    excerpt: str
    links: list[str]
    backlinks_count: int


def _strip_wikilinks(text: str) -> str:
    return WIKILINK_RE.sub(lambda m: m.group(1), text)


def _make_excerpt(content: str) -> str:
    # Drop the first heading line if present, take first non-empty paragraph.
    body = content.lstrip()
    if body.startswith("#"):
        body = body.split("\n", 1)[1] if "\n" in body else ""
    body = body.lstrip()
    para = body.split("\n\n", 1)[0]
    para = _strip_wikilinks(para).strip()
    para = re.sub(r"\s+", " ", para)
    if len(para) > EXCERPT_MAX_CHARS:
        para = para[: EXCERPT_MAX_CHARS - 1].rstrip() + "…"
    return para


def _tokenize(text: str) -> list[str]:
    return [w.lower() for w in WORD_RE.findall(text)]


@dataclass
class _DocCache:
    doc: Document
    excerpt: str
    resolved_links: list[str]
    tokens: list[str]
    token_count: int
    term_freq: Counter


class VaultService:
    """Singleton-ish vault service. Use `get_service()` to access."""

    def __init__(self, vault_path: Path) -> None:
        self.vault_path = vault_path
        self._lock = threading.Lock()
        self._loaded = False
        self._docs: dict[str, _DocCache] = {}
        self._title_to_slug: dict[str, str] = {}
        self._stem_to_slug: dict[str, str] = {}
        self._backlinks: dict[str, list[dict]] = {}
        self._tags: dict[str, list[str]] = {}
        self._idf: dict[str, float] = {}
        self._avgdl: float = 0.0

    # ----- loading -----

    def ensure_loaded(self) -> None:
        if self._loaded:
            return
        with self._lock:
            if self._loaded:
                return
            self._load()

    def reload(self) -> None:
        with self._lock:
            self._load()

    def _load(self) -> None:
        docs = load_documents(self.vault_path)
        # Title-to-slug map (case-insensitive title key).
        self._title_to_slug = {d.title.lower(): d.slug for d in docs}
        # Filename-stem-to-slug map. Obsidian wikilinks resolve by filename,
        # not by frontmatter title; the stem already equals the slug's last
        # segment, so we key by that.
        self._stem_to_slug = {d.slug.rsplit("/", 1)[-1]: d.slug for d in docs}

        # Resolve each doc's wikilinks. Try filename-stem match first
        # (Obsidian default), then frontmatter title.
        resolved_per_doc: dict[str, list[str]] = {}
        for d in docs:
            seen: set[str] = set()
            resolved: list[str] = []
            for m in WIKILINK_RE.finditer(d.content):
                raw = m.group(1).split("|", 1)[0].strip()
                # Drop alias and fragment: [[Title#section|alias]]
                raw_no_frag = raw.split("#", 1)[0].strip()
                target = (
                    self._stem_to_slug.get(slugify(raw_no_frag))
                    or self._title_to_slug.get(raw_no_frag.lower())
                )
                if not target:
                    target = slugify(raw_no_frag)  # broken link slug
                if target and target != d.slug and target not in seen:
                    seen.add(target)
                    resolved.append(target)
            resolved_per_doc[d.slug] = resolved
            # Also overwrite the doc's links with resolved ones for downstream use.
            d.links = resolved

        # Backlinks based on resolved links.
        self._backlinks = build_backlinks(docs)

        # Tags.
        tags: dict[str, list[str]] = defaultdict(list)
        for d in docs:
            for t in d.tags:
                tags[t].append(d.slug)
        self._tags = dict(tags)

        # Build doc cache + BM25 stats.
        cache: dict[str, _DocCache] = {}
        df: Counter = Counter()
        total_len = 0
        for d in docs:
            tokens = _tokenize(_strip_wikilinks(d.content) + " " + d.title)
            tf = Counter(tokens)
            cache[d.slug] = _DocCache(
                doc=d,
                excerpt=_make_excerpt(d.content),
                resolved_links=resolved_per_doc.get(d.slug, []),
                tokens=tokens,
                token_count=len(tokens),
                term_freq=tf,
            )
            total_len += len(tokens)
            for term in tf:
                df[term] += 1

        N = len(cache) or 1
        # BM25 IDF (Robertson-Spärck-Jones variant, smoothed).
        self._idf = {
            term: math.log(1 + (N - n + 0.5) / (n + 0.5)) for term, n in df.items()
        }
        self._avgdl = (total_len / N) if N else 0.0
        self._docs = cache
        self._loaded = True

    # ----- read API -----

    def get_index(self) -> list[dict]:
        self.ensure_loaded()
        out: list[dict] = []
        for c in self._docs.values():
            d = c.doc
            out.append(
                {
                    "slug": d.slug,
                    "title": d.title,
                    "type": d.type,
                    "area": d.area,
                    "tags": d.tags,
                    "sources": d.sources,
                    "updated": d.updated,
                    "excerpt": c.excerpt,
                    "links": c.resolved_links,
                    "backlinks_count": len(self._backlinks.get(d.slug, [])),
                }
            )
        # Sort by updated desc (lex), then title.
        out.sort(key=lambda e: (e["updated"], e["title"]), reverse=True)
        return out

    def get_page(self, slug: str) -> dict | None:
        self.ensure_loaded()
        c = self._docs.get(slug)
        if not c:
            return None
        d = c.doc
        return {
            "slug": d.slug,
            "title": d.title,
            "type": d.type,
            "area": d.area,
            "tags": d.tags,
            "sources": d.sources,
            "created": d.created,
            "updated": d.updated,
            "path": d.path,
            "content": d.content,
            "links": c.resolved_links,
            "backlinks": self._backlinks.get(d.slug, []),
            "excerpt": c.excerpt,
        }

    def get_tags(self) -> dict[str, list[str]]:
        self.ensure_loaded()
        return dict(self._tags)

    def stats(self) -> dict:
        self.ensure_loaded()
        types: Counter = Counter()
        areas: set[str] = set()
        for c in self._docs.values():
            types[c.doc.type] += 1
            for a in c.doc.area:
                areas.add(a)
        return {
            "notes": len(self._docs),
            "types": dict(types),
            "areas": sorted(areas),
            "tags": len(self._tags),
            "edges": sum(len(c.resolved_links) for c in self._docs.values()),
        }

    def title_to_slug(self) -> dict[str, str]:
        self.ensure_loaded()
        return dict(self._title_to_slug)

    # ----- search -----

    def search(self, query: str, k: int = 10) -> list[dict]:
        self.ensure_loaded()
        q_terms = _tokenize(query)
        if not q_terms:
            return []
        scored: list[tuple[float, str]] = []
        # BM25 params.
        k1 = 1.5
        b = 0.75
        avgdl = self._avgdl or 1.0
        for slug, c in self._docs.items():
            score = 0.0
            dl = c.token_count or 1
            for term in q_terms:
                tf = c.term_freq.get(term, 0)
                if tf == 0:
                    continue
                idf = self._idf.get(term, 0.0)
                denom = tf + k1 * (1 - b + b * dl / avgdl)
                score += idf * (tf * (k1 + 1)) / denom
            # Boost title matches.
            t_lower = c.doc.title.lower()
            for term in q_terms:
                if term in t_lower:
                    score += 2.0
            if score > 0:
                scored.append((score, slug))
        scored.sort(reverse=True)
        results: list[dict] = []
        for score, slug in scored[:k]:
            c = self._docs[slug]
            d = c.doc
            results.append(
                {
                    "slug": d.slug,
                    "title": d.title,
                    "type": d.type,
                    "score": round(score, 4),
                    "snippet": c.excerpt,
                }
            )
        return results

    def search_docs(self, query: str, k: int = 8) -> list[dict]:
        """Like search() but returns the full content for downstream prompts."""
        results = self.search(query, k=k)
        for r in results:
            c = self._docs.get(r["slug"])
            if c:
                r["content"] = c.doc.content
        return results


_service: VaultService | None = None


def get_service() -> VaultService:
    global _service
    if _service is None:
        _service = VaultService(vault_path=Path(settings.vault_path))
    return _service
