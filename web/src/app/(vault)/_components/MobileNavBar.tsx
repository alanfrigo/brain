"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

export function MobileNavBar({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  const openSearch = () => {
    setOpen(false);
    window.dispatchEvent(new CustomEvent("open-command-palette"));
  };

  return (
    <>
      <header className="sticky top-0 z-40 flex items-center gap-2 border-b border-ink-200 bg-white/80 px-3 py-2 backdrop-blur lg:hidden dark:border-ink-800 dark:bg-ink-950/80">
        <button
          type="button"
          aria-label="open navigation"
          onClick={() => setOpen(true)}
          className="flex h-10 w-10 items-center justify-center rounded border border-ink-200 text-base dark:border-ink-700"
        >
          ☰
        </button>
        <span className="ml-1 text-base font-semibold tracking-tight">BRAIN</span>
        <div className="ml-auto" />
        <button
          type="button"
          aria-label="search"
          onClick={openSearch}
          className="flex h-10 w-10 items-center justify-center rounded border border-ink-200 text-base dark:border-ink-700"
        >
          ⌕
        </button>
      </header>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setOpen(false)}
          />
          <aside className="relative h-full w-[85vw] max-w-xs overflow-y-auto border-r border-ink-200 bg-white px-4 py-5 shadow-xl dark:border-ink-800 dark:bg-ink-950">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-semibold uppercase tracking-wider text-ink-500">
                Navigate
              </span>
              <button
                type="button"
                aria-label="close navigation"
                onClick={() => setOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded border border-ink-200 dark:border-ink-700"
              >
                ×
              </button>
            </div>
            {children}
          </aside>
        </div>
      )}
    </>
  );
}
