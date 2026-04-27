"use client";

import { useCallback, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { signOut } from "next-auth/react";
import {
  fetchIndex,
  fetchPage,
  PageData,
  VaultIndex,
} from "./data";
import { AnimatedBackground, ChatPanel, Sidebar } from "./shell";
import {
  CommandPalette,
  Dashboard,
  FullChat,
  GraphView,
  TagsPage,
} from "./pages";
import { NoteView, PreviewState, WikiPreviewPortal } from "./markdown";
import { MobileBottomNav, MobileDrawer, MobileTopbar } from "./mobile";

type Page = "dashboard" | "note" | "graph" | "chat" | "tags";

export default function BrainApp() {
  const [page, setPage] = useState<Page>("dashboard");
  const [index, setIndex] = useState<VaultIndex | null>(null);
  const [indexError, setIndexError] = useState<string | null>(null);
  const [activeNoteSlug, setActiveNoteSlug] = useState<string | null>(null);
  const [activePage, setActivePage] = useState<PageData | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [pageLoading, setPageLoading] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [preview, setPreview] = useState<PreviewState>({ show: false });
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Mark body so the brain CSS scope (overflow-locked layout) activates.
  useEffect(() => {
    document.body.dataset.brain = "true";
    return () => {
      delete document.body.dataset.brain;
    };
  }, []);

  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  // Initial vault index fetch.
  useEffect(() => {
    let cancelled = false;
    fetchIndex()
      .then((idx) => {
        if (cancelled) return;
        setIndex(idx);
        if (!activeNoteSlug && idx.entries.length > 0) {
          // Default active = most recently updated (entries are pre-sorted desc).
          setActiveNoteSlug(idx.entries[0].slug);
        }
      })
      .catch((e: Error) => {
        if (!cancelled) setIndexError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch page content whenever the active slug changes.
  useEffect(() => {
    if (!activeNoteSlug) return;
    let cancelled = false;
    setPageLoading(true);
    setPageError(null);
    fetchPage(activeNoteSlug)
      .then((p) => {
        if (cancelled) return;
        setActivePage(p);
        setPageLoading(false);
        window.setTimeout(() => {
          const el = document.querySelector<HTMLElement>(".main-content");
          if (el) el.scrollTop = 0;
        }, 30);
      })
      .catch((e: Error) => {
        if (cancelled) return;
        setPageError(e.message);
        setPageLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeNoteSlug]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmdOpen(true);
      }
      if (e.key === "Escape") setCmdOpen(false);
      if ((e.metaKey || e.ctrlKey) && e.key === "1") {
        e.preventDefault();
        setPage("dashboard");
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "2") {
        e.preventDefault();
        setPage("graph");
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "3") {
        e.preventDefault();
        setPage("chat");
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "4") {
        e.preventDefault();
        setPage("tags");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const openNote = useCallback(
    (slug: string) => {
      if (!index?.byId[slug]) return;
      setDrawerOpen(false);
      const apply = () => {
        flushSync(() => {
          setActiveNoteSlug(slug);
          setPage("note");
        });
      };
      const doc = typeof document !== "undefined"
        ? (document as Document & {
            startViewTransition?: (cb: () => void) => unknown;
          })
        : null;
      if (doc?.startViewTransition) {
        doc.startViewTransition(apply);
      } else {
        apply();
      }
    },
    [index],
  );

  const goto = useCallback((p: string) => {
    if (p === "dashboard" || p === "graph" || p === "chat" || p === "tags") {
      setPage(p);
      setDrawerOpen(false);
    }
  }, []);

  const setPageMobile = useCallback((p: Page) => {
    setPage(p);
    setDrawerOpen(false);
  }, []);

  const handleLogout = useCallback(() => {
    signOut({ callbackUrl: "/signin" });
  }, []);

  const fullWidth = page === "chat" || page === "graph" || page === "tags";

  // Loading state — vault index hasn't arrived yet.
  if (!index) {
    return (
      <div className="shell">
        <AnimatedBackground enabled={true} />
        <div className="titlebar">
          <div className="brand">
            <span className="brand-logo"></span>
            <span>alan.brain</span>
            <span
              style={{
                color: "var(--fg-3)",
                fontWeight: 400,
                letterSpacing: "0.08em",
                marginLeft: 6,
              }}
            >
              loading vault…
            </span>
          </div>
        </div>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: indexError ? "var(--danger)" : "var(--fg-2)",
            fontFamily: "var(--font-mono)",
            fontSize: 12,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
          }}
        >
          {indexError ? `vault unreachable · ${indexError}` : "loading vault index…"}
        </div>
        <div className="statusbar">
          <div className="status-item">
            <span className="dot" />
            {indexError ? "offline" : "connecting"}
          </div>
          <div className="spacer" />
          <div className="status-item">v0.4.2</div>
        </div>
      </div>
    );
  }

  const activeEntry = activeNoteSlug ? index.byId[activeNoteSlug] : null;

  return (
    <div className="shell">
      <AnimatedBackground enabled={true} />

      {/* Mobile topbar — hidden on desktop via CSS */}
      <MobileTopbar
        page={page}
        activeTitle={activeEntry?.title}
        onMenu={() => setDrawerOpen(true)}
        onSearch={() => setCmdOpen(true)}
      />

      <div className="titlebar">
        <div className="brand">
          <span className="brand-logo"></span>
          <span>alan.brain</span>
          <span
            style={{
              color: "var(--fg-3)",
              fontWeight: 400,
              letterSpacing: "0.08em",
              marginLeft: 6,
            }}
          >
            v0.4.2 · {index.entries.length} notes
          </span>
        </div>
        <div className="nav">
          <button
            className={page === "dashboard" ? "active" : ""}
            onClick={() => setPageMobile("dashboard")}
          >
            Dashboard
          </button>
          <button
            className={page === "note" ? "active" : ""}
            onClick={() => setPageMobile("note")}
            disabled={!activeNoteSlug}
          >
            Note
          </button>
          <button
            className={page === "graph" ? "active" : ""}
            onClick={() => setPageMobile("graph")}
          >
            Graph
          </button>
          <button
            className={page === "chat" ? "active" : ""}
            onClick={() => setPageMobile("chat")}
          >
            Chat
          </button>
          <button
            className={page === "tags" ? "active" : ""}
            onClick={() => setPageMobile("tags")}
          >
            Tags
          </button>
        </div>
        <div className="titlebar-spacer"></div>
        <div className="right">
          <span className="dot"></span>
          <span className="meta">SYNCED</span>
          <span
            className="meta"
            onClick={() => setCmdOpen(true)}
            style={{
              cursor: "pointer",
              padding: "4px 10px",
              border: "1px solid var(--line)",
              borderRadius: 3,
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <span style={{ color: "var(--neon-3)" }}>⌕</span>
            <span>SEARCH</span>
            <span
              style={{
                padding: "1px 5px",
                border: "1px solid var(--line)",
                borderRadius: 3,
                fontSize: 9,
              }}
            >
              ⌘K
            </span>
          </span>
        </div>
      </div>

      <div className={"main" + (fullWidth ? " both-collapsed" : "")}>
        <Sidebar
          index={index}
          activeId={page === "note" ? activeNoteSlug : null}
          onOpen={openNote}
          onCmdK={() => {
            closeDrawer();
            setCmdOpen(true);
          }}
        />
        <div
          className="main-content"
          key={page + (page === "note" ? activeNoteSlug || "" : "")}
        >
          {page === "dashboard" && (
            <Dashboard
              index={index}
              onOpen={openNote}
              onGotoChat={() => setPageMobile("chat")}
            />
          )}
          {page === "note" && (
            <>
              {pageLoading && !activePage && (
                <div
                  style={{
                    padding: 48,
                    color: "var(--fg-2)",
                    fontFamily: "var(--font-mono)",
                    fontSize: 12,
                    letterSpacing: "0.1em",
                    textTransform: "uppercase",
                  }}
                >
                  loading note…
                </div>
              )}
              {pageError && (
                <div
                  style={{
                    padding: 48,
                    color: "var(--danger)",
                    fontFamily: "var(--font-mono)",
                    fontSize: 12,
                  }}
                >
                  failed to load note · {pageError}
                </div>
              )}
              {activePage && (
                <NoteView
                  page={activePage}
                  byId={index.byId}
                  titleToSlug={index.titleToSlug}
                  onOpen={openNote}
                  onPreview={setPreview}
                />
              )}
            </>
          )}
          {page === "graph" && (
            <GraphView index={index} onOpen={openNote} miniMap={true} />
          )}
          {page === "chat" && <FullChat index={index} onOpen={openNote} />}
          {page === "tags" && <TagsPage index={index} onOpen={openNote} />}
        </div>
        <ChatPanel
          contextNoteTitle={
            page === "note" && activeEntry ? activeEntry.title : null
          }
          index={index}
          onOpen={openNote}
        />
      </div>

      <div className="statusbar">
        <div className="status-item">
          <span className="dot" />
          vault · {index.entries.length} notes
        </div>
        <div className="status-item">⌘K · search</div>
        <div className="spacer" />
        <div className="status-item">v0.4.2</div>
      </div>

      {/* Mobile bottom nav — hidden on desktop via CSS */}
      <MobileBottomNav page={page} onGoto={setPageMobile} />

      {/* Mobile drawer — only renders chrome when `open` is true via CSS */}
      <MobileDrawer
        open={drawerOpen}
        onClose={closeDrawer}
        activeId={activeNoteSlug}
        page={page}
        index={index}
        onOpen={openNote}
        onGoto={goto}
        onSearch={() => setCmdOpen(true)}
        onLogout={handleLogout}
      />

      <WikiPreviewPortal state={preview} />
      <CommandPalette
        index={index}
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        onOpen={openNote}
        onGoto={goto}
      />
    </div>
  );
}
