import { notFound } from "next/navigation";
import { MarkdownRenderer } from "../_components/MarkdownRenderer";
import { Backlinks } from "../_components/Backlinks";
import { apiFetch } from "@/lib/api-client";

type PageData = {
  slug: string;
  title: string;
  type: string;
  area: string[];
  tags: string[];
  created: string;
  updated: string;
  content: string;
  backlinks: { slug: string; title: string }[];
};

export default async function VaultPage({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  const path = slug.join("/");

  const res = await apiFetch(`/page/${encodeURIComponent(path)}`);
  if (res.status === 404) notFound();
  if (!res.ok) throw new Error(`Failed to load page: ${res.status}`);

  const page: PageData = await res.json();

  return (
    <article className="mx-auto max-w-3xl">
      <header className="mb-8 border-b border-ink-200 pb-6 dark:border-ink-800">
        <div className="text-xs uppercase tracking-wider text-ink-500">
          {page.type} · {page.area.join(", ")}
        </div>
        <h1 className="mt-2 text-4xl font-bold tracking-tight">{page.title}</h1>
        {page.tags.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {page.tags.map((t) => (
              <span key={t} className="rounded bg-ink-100 px-2 py-0.5 text-xs text-ink-600 dark:bg-ink-800 dark:text-ink-400">
                {t}
              </span>
            ))}
          </div>
        )}
      </header>

      <div className="prose prose-ink dark:prose-invert max-w-none">
        <MarkdownRenderer content={page.content} />
      </div>

      <Backlinks items={page.backlinks} />
    </article>
  );
}
