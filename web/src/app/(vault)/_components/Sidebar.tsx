// Server component — fetches vault index and renders the nav tree.
// TODO(impl): group by area, collapsible sections, current-page highlight.

import Link from "next/link";
import { apiFetch } from "@/lib/api-client";

type IndexEntry = { slug: string; title: string; type: string; area: string[] };

export type SidebarData = {
  byArea: Record<string, IndexEntry[]>;
};

export async function getSidebarData(): Promise<SidebarData> {
  const res = await apiFetch("/pages");
  const pages: IndexEntry[] = res.ok ? await res.json() : [];

  const byArea = pages.reduce<Record<string, IndexEntry[]>>((acc, p) => {
    for (const a of p.area.length ? p.area : ["uncategorized"]) {
      (acc[a] ||= []).push(p);
    }
    return acc;
  }, {});

  return { byArea };
}

export function SidebarContent({ byArea }: SidebarData) {
  return (
    <>
      <Link href="/" className="block text-lg font-semibold tracking-tight">
        BRAIN
      </Link>
      <div className="mt-2 text-xs text-ink-500">
        Press <kbd className="rounded bg-ink-100 px-1 font-mono dark:bg-ink-800">⌘K</kbd>
      </div>

      <nav className="mt-6 space-y-5 text-sm">
        {Object.entries(byArea).map(([area, items]) => (
          <div key={area}>
            <div className="text-xs font-semibold uppercase tracking-wider text-ink-500">{area}</div>
            <ul className="mt-2 space-y-1">
              {items.slice(0, 30).map((p) => (
                <li key={p.slug}>
                  <Link href={`/${p.slug}`} className="block truncate text-ink-700 hover:text-ink-950 dark:text-ink-300 dark:hover:text-ink-50">
                    {p.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
    </>
  );
}

export function Sidebar({ data }: { data: SidebarData }) {
  return (
    <aside className="hidden w-64 shrink-0 border-r border-ink-200 px-4 py-6 lg:block dark:border-ink-800">
      <SidebarContent byArea={data.byArea} />
    </aside>
  );
}
