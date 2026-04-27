"use client";

import { useEffect, useMemo, useRef } from "react";
import { IndexEntry, PageData, resolveWikilink } from "./data";
import { HtmlContent } from "./html-content";

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}

function highlight(code: string, lang: string): string {
  let out = escapeHtml(code);
  if (lang === "python" || lang === "py") {
    const kws = /(\b(?:def|class|return|if|elif|else|for|while|in|not|and|or|is|None|True|False|import|from|as|with|try|except|raise|pass|lambda|yield|self)\b)/g;
    out = out.replace(/(#[^\n]*)/g, '<span class="tok-com">$1</span>');
    out = out.replace(/(&quot;[^&]*?&quot;|&#39;[^&]*?&#39;)/g, '<span class="tok-str">$1</span>');
    out = out.replace(kws, '<span class="tok-kw">$1</span>');
    out = out.replace(/\b(\d+(?:\.\d+)?)\b/g, '<span class="tok-num">$1</span>');
    out = out.replace(/(\b[a-z_][a-z0-9_]*)\(/gi, '<span class="tok-fn">$1</span>(');
  } else if (lang === "js" || lang === "javascript" || lang === "ts") {
    const kws = /(\b(?:const|let|var|function|return|if|else|for|while|in|of|new|this|null|undefined|true|false|import|from|as|export|class|extends|async|await|try|catch|throw)\b)/g;
    out = out.replace(/(\/\/[^\n]*)/g, '<span class="tok-com">$1</span>');
    out = out.replace(/(&quot;[^&]*?&quot;|&#39;[^&]*?&#39;|`[^`]*`)/g, '<span class="tok-str">$1</span>');
    out = out.replace(kws, '<span class="tok-kw">$1</span>');
    out = out.replace(/\b(\d+(?:\.\d+)?)\b/g, '<span class="tok-num">$1</span>');
  }
  return out;
}

function makeRenderInline(
  titleToSlug: Record<string, string>,
  byId: Record<string, IndexEntry>,
) {
  return (text: string): string => {
    let out = escapeHtml(text);

    out = out.replace(/!\[\[([^\]]+)\]\]/g, (_, t: string) => {
      const slug = resolveWikilink(t, titleToSlug);
      const target = slug ? byId[slug] : null;
      if (!target) {
        return `<span class="embed"><span class="embed-label">embed</span><span class="embed-content"><span class="embed-title">${escapeHtml(t)}</span><span style="color: var(--danger)">— not found</span></span></span>`;
      }
      return `<span class="embed"><span class="embed-label">embed · ${escapeHtml(target.type)}</span><span class="embed-content"><span class="embed-title">${escapeHtml(target.title)}</span> ${escapeHtml(target.excerpt || "")}</span></span>`;
    });

    out = out.replace(/\[\[([^\]]+)\]\]/g, (_, t: string) => {
      const display = t.split("|").pop()!.split("#")[0].trim();
      const slug = resolveWikilink(t, titleToSlug);
      const known = slug && byId[slug];
      const cls = known ? "wikilink" : "wikilink broken";
      const slugAttr = slug || "";
      return `<a class="${cls}" data-wikilink="${escapeHtml(slugAttr)}" data-title="${escapeHtml(display)}">${escapeHtml(display)}</a>`;
    });

    out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
    out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    out = out.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
    return out;
  };
}

export function renderMarkdown(
  md: string,
  titleToSlug: Record<string, string>,
  byId: Record<string, IndexEntry>,
): string {
  const renderInline = makeRenderInline(titleToSlug, byId);
  const lines = md.split("\n");
  let html = "";
  let i = 0;
  let inFrontmatter = false;
  while (i < lines.length) {
    const line = lines[i];
    if (i === 0 && line.trim() === "---") {
      inFrontmatter = true;
      i++;
      continue;
    }
    if (inFrontmatter) {
      if (line.trim() === "---") inFrontmatter = false;
      i++;
      continue;
    }
    if (line.startsWith("```")) {
      const lang = line.slice(3).trim();
      const buf: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) {
        buf.push(lines[i]);
        i++;
      }
      i++;
      html += `<pre data-lang="${escapeHtml(lang || "code")}"><code>${highlight(buf.join("\n"), lang)}</code></pre>`;
      continue;
    }
    if (line.trim().startsWith("$$")) {
      const buf: string[] = [];
      const inner = line.replace(/^\$\$/, "");
      if (inner.endsWith("$$")) {
        html += `<div class="math">${escapeHtml(inner.slice(0, -2))}</div>`;
        i++;
        continue;
      }
      buf.push(inner);
      i++;
      while (i < lines.length && !lines[i].includes("$$")) {
        buf.push(lines[i]);
        i++;
      }
      const last = lines[i] ? lines[i].replace(/\$\$$/, "") : "";
      buf.push(last);
      i++;
      html += `<div class="math">${escapeHtml(buf.join(" "))}</div>`;
      continue;
    }
    if (line.startsWith("> [!")) {
      const m = line.match(/^>\s*\[!(\w+)\]\s*(.*)/);
      const type = m && m[1] ? m[1].toLowerCase() : "info";
      const titleText = m && m[2] ? m[2].trim() : "";
      const buf: string[] = [];
      i++;
      while (i < lines.length && lines[i].startsWith(">")) {
        buf.push(lines[i].replace(/^>\s?/, ""));
        i++;
      }
      const inner = buf.map((b) => (b ? `<p>${renderInline(b)}</p>` : "")).join("");
      html += `<div class="callout callout-${type}"><div class="callout-title">${escapeHtml(type)}${titleText ? " · " + escapeHtml(titleText) : ""}</div>${inner}</div>`;
      continue;
    }
    const hMatch = line.match(/^(#{1,6})\s+(.*)$/);
    if (hMatch) {
      const lvl = hMatch[1].length;
      html += `<h${lvl}>${renderInline(hMatch[2])}</h${lvl}>`;
      i++;
      continue;
    }
    if (line.trim() === "---") {
      html += "<hr/>";
      i++;
      continue;
    }
    if (line.includes("|") && lines[i + 1] && /^\|?\s*[-:|\s]+\|?\s*$/.test(lines[i + 1])) {
      const headerCells = line
        .split("|")
        .map((c) => c.trim())
        .filter((c) => c.length);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) {
        rows.push(
          lines[i]
            .split("|")
            .map((c) => c.trim())
            .filter((c) => c.length),
        );
        i++;
      }
      html +=
        "<table><thead><tr>" +
        headerCells.map((h) => `<th>${renderInline(h)}</th>`).join("") +
        "</tr></thead><tbody>";
      rows.forEach((r) => {
        html += "<tr>" + r.map((c) => `<td>${renderInline(c)}</td>`).join("") + "</tr>";
      });
      html += "</tbody></table>";
      continue;
    }
    if (/^[\-*]\s/.test(line)) {
      const buf: string[] = [];
      while (i < lines.length && /^[\-*]\s/.test(lines[i])) {
        const item = lines[i].replace(/^[\-*]\s/, "");
        const taskMatch = item.match(/^\[([ xX])\]\s+(.*)/);
        if (taskMatch) {
          const done = taskMatch[1].toLowerCase() === "x";
          buf.push(
            `<li class="task${done ? " done" : ""}"><span class="box"></span><span class="label">${renderInline(taskMatch[2])}</span></li>`,
          );
        } else {
          buf.push(`<li>${renderInline(item)}</li>`);
        }
        i++;
      }
      html += "<ul>" + buf.join("") + "</ul>";
      continue;
    }
    if (/^\d+\.\s/.test(line)) {
      const buf: string[] = [];
      while (i < lines.length && /^\d+\.\s/.test(lines[i])) {
        buf.push(`<li>${renderInline(lines[i].replace(/^\d+\.\s/, ""))}</li>`);
        i++;
      }
      html += "<ol>" + buf.join("") + "</ol>";
      continue;
    }
    if (line.trim() === "") {
      i++;
      continue;
    }
    const buf: string[] = [line];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !/^[#>\-*`|]/.test(lines[i]) &&
      !/^\d+\./.test(lines[i])
    ) {
      buf.push(lines[i]);
      i++;
    }
    html += `<p>${renderInline(buf.join(" "))}</p>`;
  }
  return html;
}

// Inline-only markdown for chat messages (bold, code, line breaks).
export function renderInlineSimple(text: string): string {
  let out = text.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
  out = out.replace(/\n\n/g, "</p><p>");
  out = out.replace(/\n/g, "<br/>");
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  return "<p>" + out + "</p>";
}

// ===== Wiki preview popover =====
export type PreviewState =
  | { show: false }
  | { show: true; entry: IndexEntry; x: number; y: number };

export function WikiPreviewPortal({ state }: { state: PreviewState }) {
  if (!state.show) return null;
  const e = state.entry;
  return (
    <div className="wiki-preview show" style={{ left: state.x, top: state.y }}>
      <div className="wiki-preview-header">
        <span className="type">{e.type}</span>
        <span>{(e.area || []).join(" · ")}</span>
      </div>
      <div className="wiki-preview-body">
        <div className="pv-title">{e.title}</div>
        <div>{e.excerpt}</div>
      </div>
    </div>
  );
}

// ===== Note view =====
export function NoteView({
  page,
  byId,
  titleToSlug,
  onOpen,
  onPreview,
}: {
  page: PageData;
  byId: Record<string, IndexEntry>;
  titleToSlug: Record<string, string>;
  onOpen: (slug: string) => void;
  onPreview: (state: PreviewState) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);

  const html = useMemo(
    () => renderMarkdown(page.content, titleToSlug, byId),
    [page, titleToSlug, byId],
  );
  const backlinks = page.backlinks || [];

  // Hide any open preview popover when the active page changes so the modal
  // doesn't linger from the previous note across navigation.
  useEffect(() => {
    onPreview({ show: false });
  }, [page.slug, onPreview]);

  useEffect(() => {
    // Delegate at the document level so listeners survive re-renders and
    // any inner-DOM replacement. Capture phase + mousedown together cover
    // the cases where `click` either gets swallowed by intermediate handlers
    // or never fires (e.g. mousedown lands on the link but mouseup drifts
    // onto the floating preview popover, which cancels the click).
    const findLink = (target: EventTarget | null): HTMLAnchorElement | null => {
      if (!(target instanceof Element)) return null;
      const link = target.closest<HTMLAnchorElement>("a.wikilink");
      if (!link || !ref.current || !ref.current.contains(link)) return null;
      return link;
    };

    let lastNavAt = 0;
    const navigate = (slug: string) => {
      const now = Date.now();
      // Guard against double-fire when both mousedown and click resolve.
      if (now - lastNavAt < 300) return;
      lastNavAt = now;
      onPreview({ show: false });
      onOpen(slug);
    };

    const isTouch =
      typeof window !== "undefined" &&
      window.matchMedia("(hover: none)").matches;

    if (isTouch) {
      // Touch path: long-press shows preview; quick tap navigates.
      let pressTimer: number | null = null;
      let pressedLink: HTMLAnchorElement | null = null;
      let suppressClick = false;
      let startX = 0;
      let startY = 0;
      const MOVE_THRESHOLD = 8;
      const PRESS_MS = 400;

      const cancelPress = () => {
        if (pressTimer != null) {
          window.clearTimeout(pressTimer);
          pressTimer = null;
        }
        pressedLink = null;
      };

      const onPointerDown = (e: PointerEvent) => {
        const a = findLink(e.target);
        if (!a) {
          // Tap outside any wikilink dismisses any open preview popover.
          onPreview({ show: false });
          return;
        }
        pressedLink = a;
        suppressClick = false;
        startX = e.clientX;
        startY = e.clientY;
        pressTimer = window.setTimeout(() => {
          if (!pressedLink) return;
          const slug = pressedLink.getAttribute("data-wikilink");
          const target = slug ? byId[slug] : null;
          if (target) {
            const r = pressedLink.getBoundingClientRect();
            onPreview({
              show: true,
              entry: target,
              x: Math.min(r.left, window.innerWidth - 380),
              y: r.bottom + 6,
            });
          }
          suppressClick = true;
          pressTimer = null;
        }, PRESS_MS);
      };

      const onPointerMove = (e: PointerEvent) => {
        if (pressTimer == null) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        if (Math.abs(dx) + Math.abs(dy) > MOVE_THRESHOLD) cancelPress();
      };

      const onPointerEnd = () => {
        cancelPress();
      };

      const onClick = (e: MouseEvent) => {
        if (suppressClick) {
          e.preventDefault();
          e.stopPropagation();
          suppressClick = false;
          return;
        }
        if (e.button !== 0) return;
        const a = findLink(e.target);
        if (!a) return;
        e.preventDefault();
        const slug = a.getAttribute("data-wikilink");
        if (slug && byId[slug]) navigate(slug);
      };

      document.addEventListener("pointerdown", onPointerDown);
      document.addEventListener("pointermove", onPointerMove);
      document.addEventListener("pointerup", onPointerEnd);
      document.addEventListener("pointercancel", onPointerEnd);
      document.addEventListener("click", onClick, true);
      return () => {
        cancelPress();
        document.removeEventListener("pointerdown", onPointerDown);
        document.removeEventListener("pointermove", onPointerMove);
        document.removeEventListener("pointerup", onPointerEnd);
        document.removeEventListener("pointercancel", onPointerEnd);
        document.removeEventListener("click", onClick, true);
        onPreview({ show: false });
      };
    }

    // Desktop path: hover to preview, click to navigate.
    const handleActivate = (e: MouseEvent) => {
      // Only primary button.
      if (e.button !== 0) return;
      const a = findLink(e.target);
      if (!a) {
        // Click outside any wikilink dismisses any open preview popover.
        onPreview({ show: false });
        return;
      }
      e.preventDefault();
      const slug = a.getAttribute("data-wikilink");
      if (slug && byId[slug]) navigate(slug);
    };

    // mouseover / mouseout bubble (mouseenter / mouseleave do not), so we use
    // those for delegation and check relatedTarget to detect link entry/exit.
    const onMouseOver = (e: MouseEvent) => {
      const a = findLink(e.target);
      if (!a) return;
      const related = e.relatedTarget instanceof Element ? e.relatedTarget : null;
      if (related && a.contains(related)) return;
      const slug = a.getAttribute("data-wikilink");
      const target = slug ? byId[slug] : null;
      if (!target) return;
      const r = a.getBoundingClientRect();
      onPreview({
        show: true,
        entry: target,
        x: Math.min(r.left, window.innerWidth - 380),
        y: r.bottom + 6,
      });
    };

    const onMouseOut = (e: MouseEvent) => {
      const a = findLink(e.target);
      if (!a) return;
      const related = e.relatedTarget instanceof Element ? e.relatedTarget : null;
      if (related && a.contains(related)) return;
      onPreview({ show: false });
    };

    // Capture phase so we see clicks before any ancestor handler can stop
    // propagation; mousedown as a backstop in case the click event itself
    // never fires (mousedown→preview popover→mouseup pattern cancels it).
    document.addEventListener("click", handleActivate, true);
    document.addEventListener("mousedown", handleActivate, true);
    document.addEventListener("mouseover", onMouseOver);
    document.addEventListener("mouseout", onMouseOut);
    return () => {
      document.removeEventListener("click", handleActivate, true);
      document.removeEventListener("mousedown", handleActivate, true);
      document.removeEventListener("mouseover", onMouseOver);
      document.removeEventListener("mouseout", onMouseOut);
      onPreview({ show: false });
    };
  }, [onOpen, onPreview, byId]);

  return (
    <div className="note" key={page.slug} ref={ref}>
      <div className="note-frontmatter">
        <span className={`pill type-${page.type}`}>{page.type}</span>
        {(page.area || []).map((a) => (
          <span className="pill" key={a}>
            area · {a}
          </span>
        ))}
        <span className="pill">updated · {page.updated || "—"}</span>
        {page.sources > 0 && <span className="pill">sources · {page.sources}</span>}
        {(page.tags || []).slice(0, 4).map((t) => (
          <span className="pill" key={t}>
            #{t}
          </span>
        ))}
      </div>
      <HtmlContent html={html} />
      {backlinks.length > 0 && (
        <div className="backlinks">
          <div className="backlinks-title">
            {backlinks.length} Backlink{backlinks.length > 1 ? "s" : ""}
          </div>
          {backlinks.map((b) => (
            <div className="backlink" key={b.slug} onClick={() => onOpen(b.slug)}>
              <div className="backlink-title">{b.title}</div>
              <div className="backlink-excerpt">
                {byId[b.slug]?.excerpt || ""}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
