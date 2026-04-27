"use client";

import { useEffect, useMemo, useState } from "react";
import type { IndexEntry, VaultIndex } from "./data";

export type MobilePage = "dashboard" | "note" | "graph" | "chat" | "tags";

type SectionKey = "area" | "concept" | "entity" | "daily";

const SECTION_META: { key: SectionKey; label: string; icon: string }[] = [
  { key: "area", label: "Areas", icon: "◆" },
  { key: "concept", label: "Concepts", icon: "○" },
  { key: "entity", label: "Entities", icon: "◇" },
  { key: "daily", label: "Daily", icon: "▸" },
];

const QUICK_NAV: { id: Exclude<MobilePage, "note">; icon: string; label: string }[] = [
  { id: "dashboard", icon: "▦", label: "Home" },
  { id: "graph", icon: "◯", label: "Graph" },
  { id: "chat", icon: "✎", label: "Chat" },
  { id: "tags", icon: "#", label: "Tags" },
];

const BOTTOM_NAV: { id: MobilePage; icon: string; label: string }[] = [
  { id: "dashboard", icon: "▦", label: "Home" },
  { id: "note", icon: "◳", label: "Note" },
  { id: "graph", icon: "◯", label: "Graph" },
  { id: "chat", icon: "✎", label: "Chat" },
  { id: "tags", icon: "#", label: "Tags" },
];

export function MobileTopbar({
  page,
  activeTitle,
  onMenu,
  onSearch,
}: {
  page: MobilePage;
  activeTitle?: string | null;
  onMenu: () => void;
  onSearch: () => void;
}) {
  const titles: Record<MobilePage, string> = {
    dashboard: "Dashboard",
    note: activeTitle || "Note",
    graph: "Graph",
    chat: "Chat",
    tags: "Tags",
  };
  return (
    <div className="m-topbar">
      <button className="m-menu-btn" onClick={onMenu} aria-label="Open menu">
        <span className="bars">
          <span />
          <span />
          <span />
        </span>
      </button>
      <div className="m-brand">
        <span className="m-brand-logo" />
        <span
          style={{
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
            maxWidth: "40vw",
          }}
        >
          {titles[page] || "alan.brain"}
        </span>
      </div>
      <span className="m-topbar-spacer" />
      <span className="m-topbar-search" onClick={onSearch}>
        <span className="ico">⌕</span>
        <span>Search</span>
      </span>
      <button
        className="m-topbar-iconbtn"
        onClick={onSearch}
        aria-label="Search"
      >
        ⌕
      </button>
    </div>
  );
}

export function MobileBottomNav({
  page,
  onGoto,
}: {
  page: MobilePage;
  onGoto: (p: MobilePage) => void;
}) {
  return (
    <div className="m-bottomnav">
      {BOTTOM_NAV.map((it) => (
        <button
          key={it.id}
          className={"item" + (page === it.id ? " active" : "")}
          onClick={() => onGoto(it.id)}
        >
          <span className="ico">{it.icon}</span>
          <span className="label">{it.label}</span>
        </button>
      ))}
    </div>
  );
}

export function MobileDrawer({
  open,
  onClose,
  activeId,
  page,
  index,
  onOpen,
  onGoto,
  onSearch,
  onLogout,
}: {
  open: boolean;
  onClose: () => void;
  activeId: string | null;
  page: MobilePage;
  index: VaultIndex;
  onOpen: (slug: string) => void;
  onGoto: (p: MobilePage) => void;
  onSearch: () => void;
  onLogout: () => void;
}) {
  const [collapsedSec, setCollapsedSec] = useState<Record<string, boolean>>({});

  const groups = useMemo(() => {
    const g: Record<SectionKey, IndexEntry[]> = {
      area: [],
      concept: [],
      entity: [],
      daily: [],
    };
    for (const n of index.entries) {
      const t = n.type as SectionKey;
      if (g[t]) g[t].push(n);
    }
    (Object.keys(g) as SectionKey[]).forEach((k) =>
      g[k].sort((a, b) => a.title.localeCompare(b.title)),
    );
    return g;
  }, [index]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const tog = (k: SectionKey) =>
    setCollapsedSec((s) => ({ ...s, [k]: !s[k] }));

  const goto = (p: MobilePage) => {
    onGoto(p);
    onClose();
  };
  const openNote = (slug: string) => {
    onOpen(slug);
    onClose();
  };

  return (
    <>
      <div
        className={"m-drawer-backdrop" + (open ? " open" : "")}
        onClick={onClose}
      />
      <aside
        className={"m-drawer" + (open ? " open" : "")}
        aria-hidden={!open}
      >
        <div className="m-drawer-header">
          <span className="brand-logo" />
          <span className="brand">alan.brain</span>
          <span className="ver">v0.4.2</span>
        </div>

        <div
          className="m-drawer-search"
          onClick={() => {
            onClose();
            window.setTimeout(onSearch, 220);
          }}
        >
          <span className="ico">⌕</span>
          <span>Search vault…</span>
          <span className="key">⌘K</span>
        </div>

        <div className="m-drawer-quicknav">
          {QUICK_NAV.map((q) => (
            <button
              key={q.id}
              className={"qn" + (page === q.id ? " active" : "")}
              onClick={() => goto(q.id)}
            >
              <span className="ico">{q.icon}</span>
              <span>{q.label}</span>
            </button>
          ))}
        </div>

        <div className="m-drawer-tree">
          <div
            style={{
              padding: "10px 8px 6px",
              fontFamily: "var(--font-mono)",
              fontSize: 10,
              letterSpacing: "0.15em",
              textTransform: "uppercase",
              color: "var(--fg-2)",
              display: "flex",
              justifyContent: "space-between",
            }}
          >
            <span>Vault</span>
            <span style={{ color: "var(--neon-3)" }}>
              {index.entries.length} notes
            </span>
          </div>
          {SECTION_META.map((s) => (
            <div
              className={
                "tree-section" + (collapsedSec[s.key] ? " collapsed" : "")
              }
              key={s.key}
            >
              <div
                className="tree-section-label"
                onClick={() => tog(s.key)}
              >
                <span className="caret">▾</span>
                <span>{s.label}</span>
                <span style={{ marginLeft: "auto", color: "var(--fg-3)" }}>
                  {groups[s.key]?.length || 0}
                </span>
              </div>
              <div className="tree-list">
                {(groups[s.key] || []).map((n) => (
                  <div
                    key={n.slug}
                    className={
                      "tree-item" +
                      (activeId === n.slug && page === "note" ? " active" : "")
                    }
                    onClick={() => openNote(n.slug)}
                  >
                    <span className="icon">{s.icon}</span>
                    <span className="label">{n.title}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="m-drawer-footer">
          <button className="item">
            <span className="dot" />
            <span>SYNCED</span>
          </button>
          <button
            className="item"
            onClick={() => {
              onClose();
              window.setTimeout(onLogout, 220);
            }}
          >
            <span>LOGOUT</span>
          </button>
        </div>
      </aside>
    </>
  );
}
