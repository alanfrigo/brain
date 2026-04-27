// API client + shared types for the brain UI. NO hardcoded notes — every
// piece of content reaches the UI through the Next.js API routes which
// proxy the FastAPI backend, which reads the real Obsidian vault on disk.

import { slugify } from "@/lib/slug";

export type NoteType =
  | "concept"
  | "entity"
  | "area"
  | "daily"
  | "source"
  | string;

export type IndexEntry = {
  slug: string;
  title: string;
  type: NoteType;
  area: string[];
  tags: string[];
  sources: number;
  updated: string;
  excerpt: string;
  links: string[];
  backlinks_count: number;
};

export type PageData = IndexEntry & {
  created: string;
  path: string;
  content: string;
  backlinks: { slug: string; title: string }[];
};

export type VaultIndex = {
  entries: IndexEntry[];
  byId: Record<string, IndexEntry>;
  titleToSlug: Record<string, string>; // lowercase title → slug
  tags: Record<string, string[]>;
};

export type VaultStats = {
  notes: number;
  types: Record<string, number>;
  areas: string[];
  tags: number;
  edges: number;
  vector?: {
    online: boolean;
    chunks: number;
    provider: string;
  };
};

export type Citation = { slug: string; title: string };

export async function fetchIndex(): Promise<VaultIndex> {
  const res = await fetch("/api/pages", { cache: "no-store" });
  if (!res.ok) throw new Error(`pages: ${res.status}`);
  const entries: IndexEntry[] = await res.json();
  const byId: Record<string, IndexEntry> = {};
  const titleToSlug: Record<string, string> = {};
  const tags: Record<string, string[]> = {};
  for (const e of entries) {
    byId[e.slug] = e;
    // Obsidian wikilinks resolve by filename stem; the slug's last segment
    // is slugify(stem). Also key by title for users who type the human title.
    const stem = e.slug.split("/").pop() ?? "";
    if (stem) titleToSlug[stem] = e.slug;
    titleToSlug[e.title.toLowerCase()] = e.slug;
    for (const t of e.tags || []) {
      (tags[t] ||= []).push(e.slug);
    }
  }
  return { entries, byId, titleToSlug, tags };
}

export async function fetchPage(slug: string): Promise<PageData> {
  const segments = slug.split("/").map(encodeURIComponent).join("/");
  const res = await fetch(`/api/page/${segments}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`page ${slug}: ${res.status}`);
  return res.json();
}

export async function fetchStats(): Promise<VaultStats | null> {
  try {
    const res = await fetch("/api/stats", { cache: "no-store" });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function searchVault(
  q: string,
  k = 12,
): Promise<{ slug: string; title: string; type: string; snippet: string; score: number }[]> {
  if (!q.trim()) return [];
  const res = await fetch(
    `/api/search?q=${encodeURIComponent(q)}&k=${k}`,
    { cache: "no-store" },
  );
  if (!res.ok) return [];
  const body = await res.json();
  return body?.results || [];
}

// Convert a wikilink `[[Title]]` (or `[[Title|alias]]`/`[[Title#section]]`)
// to its slug. Tries the slugified link text first (matches Obsidian's
// filename-based linking), then falls back to a frontmatter-title lookup.
export function resolveWikilink(
  rawText: string,
  titleToSlug: Record<string, string>,
): string | null {
  const noAlias = rawText.split("|", 1)[0];
  const noFrag = noAlias.split("#", 1)[0].trim();
  return (
    titleToSlug[slugify(noFrag)] ||
    titleToSlug[noFrag.toLowerCase()] ||
    null
  );
}
