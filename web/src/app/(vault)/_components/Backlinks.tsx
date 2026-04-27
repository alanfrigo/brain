import Link from "next/link";

export function Backlinks({ items }: { items: { slug: string; title: string }[] }) {
  if (items.length === 0) return null;

  return (
    <section className="mt-16 border-t border-ink-200 pt-6 dark:border-ink-800">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-500">Backlinks</h2>
      <ul className="mt-3 space-y-1 text-sm">
        {items.map((b) => (
          <li key={b.slug}>
            <Link href={`/${b.slug}`} className="text-ink-700 hover:underline dark:text-ink-300">
              {b.title}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
