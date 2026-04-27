"use client";

// ⌘K command palette: search + ask. GitHub Copilot style.
// TODO(impl): full keyboard nav, debounced search, SSE chat stream rendering with citations.

import { useEffect, useState } from "react";

type Tab = "search" | "ask";

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>("search");
  const [query, setQuery] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      } else if (e.key === "Escape") {
        setOpen(false);
      }
    };
    const onOpenEvent = () => setOpen(true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("open-command-palette", onOpenEvent);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("open-command-palette", onOpenEvent);
    };
  }, []);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-3 pt-[8vh] sm:p-4 sm:pt-[10vh]" onClick={() => setOpen(false)}>
      <div
        className="w-full max-w-xl overflow-hidden rounded-lg border border-ink-200 bg-white shadow-xl dark:border-ink-800 dark:bg-ink-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center border-b border-ink-200 dark:border-ink-800">
          {(["search", "ask"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-1 px-4 py-3 text-sm capitalize ${tab === t ? "bg-ink-100 dark:bg-ink-800" : ""}`}
            >
              {t === "search" ? "Buscar" : "Perguntar"}
            </button>
          ))}
          <button
            type="button"
            aria-label="close"
            onClick={() => setOpen(false)}
            className="flex h-11 w-11 items-center justify-center text-lg text-ink-500 hover:text-ink-900 dark:hover:text-ink-100"
          >
            ×
          </button>
        </div>
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={tab === "search" ? "Buscar páginas..." : "Pergunte qualquer coisa..."}
          className="w-full bg-transparent px-4 py-3 text-base outline-none placeholder:text-ink-400"
          style={{ fontSize: "16px" }}
        />
        <div className="max-h-[60vh] overflow-y-auto border-t border-ink-200 p-2 text-sm text-ink-500 dark:border-ink-800">
          {/* TODO(impl): render results or chat stream */}
          {tab === "search" ? "Resultados aparecem aqui." : "Resposta com citações aparece aqui."}
        </div>
      </div>
    </div>
  );
}
