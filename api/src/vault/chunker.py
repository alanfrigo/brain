"""Markdown-aware chunker.

Splits content along headings, then sub-splits oversized blocks. Each chunk
inherits the page's frontmatter metadata so the vector store can filter by
type/area/tag.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

from src.vault.loader import Document

HEADING_RE = re.compile(r"^(#{1,6})\s+(.+)$", re.MULTILINE)
# Rough char count for ~500 tokens (assuming ~4 chars/token average).
CHUNK_CHAR_TARGET = 2000
CHUNK_CHAR_OVERLAP = 200


@dataclass
class Chunk:
    id: str  # f"{slug}::{idx}"
    slug: str
    title: str
    type: str
    area: list[str]
    tags: list[str]
    heading_path: list[str]  # ["H1", "H2"...] context for the chunk
    text: str

    def metadata(self) -> dict:
        return {
            "slug": self.slug,
            "title": self.title,
            "type": self.type,
            "area": ",".join(self.area),
            "tags": ",".join(self.tags),
            "heading_path": " > ".join(self.heading_path),
        }


def chunk_document(doc: Document) -> list[Chunk]:
    """Split a document into chunks by heading, then by char window.

    TODO(impl): respect code blocks (don't split mid-fence), use a tokenizer
    for accurate sizing instead of char count.
    """
    chunks: list[Chunk] = []
    sections = _split_by_headings(doc.content)
    idx = 0
    for heading_path, body in sections:
        for piece in _window(body, CHUNK_CHAR_TARGET, CHUNK_CHAR_OVERLAP):
            chunks.append(
                Chunk(
                    id=f"{doc.slug}::{idx}",
                    slug=doc.slug,
                    title=doc.title,
                    type=doc.type,
                    area=doc.area,
                    tags=doc.tags,
                    heading_path=heading_path,
                    text=piece,
                )
            )
            idx += 1
    return chunks


def _split_by_headings(content: str) -> list[tuple[list[str], str]]:
    """Return list of (heading_path, body) for each section between headings."""
    matches = list(HEADING_RE.finditer(content))
    if not matches:
        return [([], content.strip())]

    sections: list[tuple[list[str], str]] = []
    stack: list[tuple[int, str]] = []  # (level, text)

    # Preamble before first heading.
    if matches[0].start() > 0:
        pre = content[: matches[0].start()].strip()
        if pre:
            sections.append(([], pre))

    for i, m in enumerate(matches):
        level = len(m.group(1))
        text = m.group(2).strip()
        # Pop deeper or equal levels off the stack.
        while stack and stack[-1][0] >= level:
            stack.pop()
        stack.append((level, text))
        path = [t for _, t in stack]
        body_start = m.end()
        body_end = matches[i + 1].start() if i + 1 < len(matches) else len(content)
        body = content[body_start:body_end].strip()
        if body:
            sections.append((path, body))
    return sections


def _window(text: str, size: int, overlap: int) -> list[str]:
    if len(text) <= size:
        return [text]
    out: list[str] = []
    step = size - overlap
    start = 0
    while start < len(text):
        out.append(text[start : start + size])
        start += step
    return out
