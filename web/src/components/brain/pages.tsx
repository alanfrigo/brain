"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Citation,
  IndexEntry,
  NoteType,
  VaultIndex,
} from "./data";
import { streamChat, type ChatStatus } from "./shell";
import { renderInlineSimple } from "./markdown";
import { HtmlContent } from "./html-content";

// ===== Dashboard =====
export function Dashboard({
  index,
  onOpen,
  onGotoChat,
}: {
  index: VaultIndex;
  onOpen: (id: string) => void;
  onGotoChat: () => void;
}) {
  const recent = useMemo(() => {
    const all = [...index.entries].sort((a, b) =>
      (b.updated || "").localeCompare(a.updated || ""),
    );
    return all.slice(0, 6);
  }, [index]);

  const stats = useMemo(() => {
    const counts: Record<string, number> = {};
    let totalBacklinks = 0;
    for (const e of index.entries) {
      counts[e.type] = (counts[e.type] || 0) + 1;
      totalBacklinks += e.backlinks_count || 0;
    }
    return [
      { label: "Total Notes", value: index.entries.length, delta: "vault index" },
      { label: "Concepts", value: counts.concept || 0, delta: "wiki/concepts" },
      { label: "Entities", value: counts.entity || 0, delta: "wiki/entities" },
      { label: "Backlinks", value: totalBacklinks, delta: "resolved" },
    ];
  }, [index]);

  const tags = useMemo(() => {
    return Object.entries(index.tags)
      .map(([t, ids]) => ({ t, c: ids.length }))
      .sort((a, b) => b.c - a.c)
      .slice(0, 14);
  }, [index]);

  const areas = useMemo(() => {
    const s = new Set<string>();
    for (const e of index.entries) for (const a of e.area) s.add(a);
    return Array.from(s);
  }, [index]);

  const lastSync = useMemo(() => {
    let max = "";
    for (const e of index.entries) {
      if ((e.updated || "") > max) max = e.updated || "";
    }
    return max || "—";
  }, [index]);

  return (
    <div className="dashboard">
      <div className="dashboard-greeting">// good evening, alan</div>
      <h1 className="dashboard-title">
        Alan&apos;s <span className="accent">Brain</span>
      </h1>
      <div className="dashboard-subtitle">
        {index.entries.length} notes · {areas.length} areas · last update{" "}
        {lastSync} · status{" "}
        <span style={{ color: "var(--good)" }}>● online</span>
      </div>

      <div className="stats-grid">
        {stats.map((s) => (
          <div className="stat-card" key={s.label}>
            <div className="label">{s.label}</div>
            <div className="value">{s.value}</div>
            <div className="delta">↗ {s.delta}</div>
            <svg className="spark" viewBox="0 0 100 30" preserveAspectRatio="none">
              <polyline
                points="0,22 12,18 24,20 36,12 48,15 60,8 72,10 84,4 100,2"
                fill="none"
                stroke="var(--neon)"
                strokeWidth="1"
                opacity="0.7"
              />
            </svg>
          </div>
        ))}
      </div>

      <div className="dash-section">
        <div className="dash-section-header">
          <div className="dash-section-title">Quick Chat</div>
          <span
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: 10,
              color: "var(--fg-3)",
              letterSpacing: "0.1em",
            }}
          >
            grounded · vault
          </span>
        </div>
        <div className="quick-chat">
          <div className="quick-chat-title">
            <span style={{ color: "var(--neon)" }}>▸</span> Ask your brain
          </div>
          <div className="quick-chat-input" onClick={onGotoChat}>
            What did I capture this week?
          </div>
          <div className="quick-chat-suggestions">
            <span className="qc-pill" onClick={onGotoChat}>
              resume os conceitos âncora
            </span>
            <span className="qc-pill" onClick={onGotoChat}>
              tarefas em aberto
            </span>
            <span className="qc-pill" onClick={onGotoChat}>
              o que mudou nos últimos 7 dias
            </span>
            <span className="qc-pill" onClick={onGotoChat}>
              tradeoffs entre harness fechado e aberto
            </span>
          </div>
        </div>
      </div>

      <div className="dash-section">
        <div className="dash-section-header">
          <div className="dash-section-title">Recent Notes</div>
          <span
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: 10,
              color: "var(--fg-3)",
            }}
          >
            updated · desc
          </span>
        </div>
        <div className="dash-grid-2">
          {recent.map((n) => (
            <div className="recent-card" key={n.slug} onClick={() => onOpen(n.slug)}>
              <div className="meta">
                <span className="type">{n.type}</span>
                <span>·</span>
                <span>{n.updated || "—"}</span>
                {(n.tags || []).slice(0, 2).map((t) => (
                  <span key={t}>· #{t}</span>
                ))}
              </div>
              <div className="ttl">{n.title}</div>
              <div className="excerpt">{n.excerpt}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="dash-section">
        <div className="dash-section-header">
          <div className="dash-section-title">Top Tags</div>
          <span
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: 10,
              color: "var(--fg-3)",
            }}
          >
            {Object.keys(index.tags).length} total
          </span>
        </div>
        <div className="tag-cloud">
          {tags.map(({ t, c }) => (
            <span className="tag" key={t}>
              {t}
              <span className="count">{c}</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

// ===== Graph view =====
type GraphPosition = {
  x: number;
  y: number;
  type: NoteType;
  title: string;
  degree: number;
};

const TYPE_COLORS: Record<string, string> = {
  area: "#fbbf24",
  concept: "#22d3ee",
  entity: "#60a5fa",
  daily: "#34d399",
  source: "#a78bfa",
};

function colorFor(type: string): string {
  return TYPE_COLORS[type] || "#60a5fa";
}

export function GraphView({
  index,
  onOpen,
  miniMap = true,
}: {
  index: VaultIndex;
  onOpen: (id: string) => void;
  miniMap?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [tip, setTip] = useState<
    | { show: false }
    | { show: true; x: number; y: number; title: string; type: string }
  >({ show: false });
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [view, setView] = useState<{
    zoom: number;
    pan: { x: number; y: number };
  }>({ zoom: 1, pan: { x: 0, y: 0 } });
  const [drag, setDrag] = useState<null | {
    startVb: { x: number; y: number };
    startPan: { x: number; y: number };
    moved: boolean;
  }>(null);
  const ZOOM_MIN = 0.25;
  const ZOOM_MAX = 4;

  // Active pointer tracking (mouse + touch unified). Pinch uses two pointers.
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ dist: number } | null>(null);

  const screenToVb = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const out = pt.matrixTransform(ctm.inverse());
    return { x: out.x, y: out.y };
  }, []);

  const applyZoom = useCallback(
    (factor: number, anchorClientX: number, anchorClientY: number) => {
      const m = screenToVb(anchorClientX, anchorClientY);
      setView((v) => {
        const z = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, v.zoom * factor));
        return {
          zoom: z,
          pan: {
            x: m.x - ((m.x - v.pan.x) / v.zoom) * z,
            y: m.y - ((m.y - v.pan.y) / v.zoom) * z,
          },
        };
      });
    },
    [screenToVb],
  );

  // Native wheel listener so we can preventDefault (React onWheel is passive).
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      applyZoom(factor, e.clientX, e.clientY);
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, [applyZoom]);

  const onSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    // Only react to primary button on mouse; touch/pen always pass.
    if (e.pointerType === "mouse" && e.button !== 0) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    e.currentTarget.setPointerCapture(e.pointerId);

    if (pointersRef.current.size === 2) {
      const [a, b] = Array.from(pointersRef.current.values());
      pinchRef.current = {
        dist: Math.hypot(a.x - b.x, a.y - b.y),
      };
      // Pinch supersedes pan.
      setDrag(null);
    } else if (pointersRef.current.size === 1) {
      pinchRef.current = null;
      setDrag({
        startVb: screenToVb(e.clientX, e.clientY),
        startPan: view.pan,
        moved: false,
      });
    }
  };

  const onSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2 && pinchRef.current) {
      const [p1, p2] = Array.from(pointersRef.current.values());
      const dist = Math.hypot(p1.x - p2.x, p1.y - p2.y);
      if (pinchRef.current.dist > 0) {
        const factor = dist / pinchRef.current.dist;
        const midX = (p1.x + p2.x) / 2;
        const midY = (p1.y + p2.y) / 2;
        applyZoom(factor, midX, midY);
      }
      pinchRef.current.dist = dist;
      return;
    }

    if (!drag) return;
    const cur = screenToVb(e.clientX, e.clientY);
    const dx = cur.x - drag.startVb.x;
    const dy = cur.y - drag.startVb.y;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) < 2) return;
    if (!drag.moved) {
      setDrag({ ...drag, moved: true });
      setTip({ show: false });
    }
    setView((v) => ({
      zoom: v.zoom,
      pan: { x: drag.startPan.x + dx, y: drag.startPan.y + dy },
    }));
  };

  const onSvgPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchRef.current = null;
    }
    if (pointersRef.current.size === 0) {
      setDrag(null);
    }
  };
  const endDrag = () => setDrag(null);

  const zoomBy = (factor: number) => {
    setView((v) => {
      const z = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, v.zoom * factor));
      // Zoom around viewBox center (cx=500, cy=350).
      const m = { x: 500, y: 350 };
      return {
        zoom: z,
        pan: {
          x: m.x - ((m.x - v.pan.x) / v.zoom) * z,
          y: m.y - ((m.y - v.pan.y) / v.zoom) * z,
        },
      };
    });
  };
  const resetView = () => setView({ zoom: 1, pan: { x: 0, y: 0 } });

  const layout = useMemo(() => {
    const notes = index.entries;
    const W = 1000;
    const H = 700;
    const cx = W / 2;
    const cy = H / 2;
    const positions: Record<string, GraphPosition> = {};
    // Concentric rings per type. Outer ring must fit within H/2 (350) minus padding.
    const ringRadius: Record<string, number> = {
      area: 60,
      concept: 160,
      entity: 230,
      daily: 280,
      source: 320,
    };
    const UNKNOWN_RADIUS = 200;
    const bucket = (t: string) => (t in ringRadius ? t : "_other");
    const counts: Record<string, number> = {};
    const totals: Record<string, number> = {};
    notes.forEach((n) => {
      const b = bucket(n.type);
      totals[b] = (totals[b] || 0) + 1;
    });
    notes.forEach((n, i) => {
      const b = bucket(n.type);
      const r = ringRadius[n.type] ?? UNKNOWN_RADIUS;
      const total = totals[b] || 1;
      counts[b] = (counts[b] || 0);
      const angle =
        (counts[b]++ / total) * Math.PI * 2 + (n.type === "concept" ? 0.3 : 0);
      const jitter = (i % 5) * 4;
      positions[n.slug] = {
        x: cx + Math.cos(angle) * (r + jitter),
        y: cy + Math.sin(angle) * (r + jitter),
        type: n.type,
        title: n.title,
        degree: (n.links?.length || 0) + (n.backlinks_count || 0),
      };
    });
    const edges: { a: string; b: string }[] = [];
    const seen = new Set<string>();
    notes.forEach((n) => {
      (n.links || []).forEach((t) => {
        if (!positions[t]) return;
        const key = [n.slug, t].sort().join("|");
        if (seen.has(key)) return;
        seen.add(key);
        edges.push({ a: n.slug, b: t });
      });
    });
    return { positions, edges, W, H };
  }, [index]);

  const presentTypes = useMemo(() => {
    const s = new Set<string>();
    for (const e of index.entries) s.add(e.type);
    return Array.from(s);
  }, [index]);

  return (
    <div
      className={"graph-stage" + (drag?.moved ? " dragging" : "")}
      ref={ref}
    >
      <svg
        ref={svgRef}
        className="graph-canvas"
        viewBox={`0 0 ${layout.W} ${layout.H}`}
        preserveAspectRatio="xMidYMid meet"
        onPointerDown={onSvgPointerDown}
        onPointerMove={onSvgPointerMove}
        onPointerUp={onSvgPointerUp}
        onPointerCancel={onSvgPointerUp}
        onPointerLeave={endDrag}
        style={{ touchAction: "none" }}
      >
        <defs>
          <radialGradient id="nodeGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(96,165,250,0.6)" />
            <stop offset="100%" stopColor="rgba(96,165,250,0)" />
          </radialGradient>
          <filter id="glow">
            <feGaussianBlur stdDeviation="3" />
          </filter>
        </defs>
        <g
          transform={`translate(${view.pan.x} ${view.pan.y}) scale(${view.zoom})`}
        >
        {layout.edges.map((e, i) => {
          const a = layout.positions[e.a];
          const b = layout.positions[e.b];
          if (!a || !b) return null;
          const active = hoverId && (e.a === hoverId || e.b === hoverId);
          return (
            <line
              key={i}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke={active ? "#22d3ee" : "rgba(96,165,250,0.18)"}
              strokeWidth={active ? 1.5 : 0.6}
              style={{
                filter: active ? "drop-shadow(0 0 4px #22d3ee)" : "none",
                transition: "all 200ms ease",
              }}
            />
          );
        })}
        {layout.edges.slice(0, 12).map((e, i) => {
          const a = layout.positions[e.a];
          const b = layout.positions[e.b];
          if (!a || !b) return null;
          return (
            <circle key={"p" + i} r="2" fill="#22d3ee" filter="url(#glow)">
              <animateMotion
                dur={`${3 + i * 0.5}s`}
                repeatCount="indefinite"
                path={`M${a.x},${a.y} L${b.x},${b.y}`}
                begin={`${i * 0.3}s`}
              />
              <animate
                attributeName="opacity"
                values="0;1;1;0"
                dur={`${3 + i * 0.5}s`}
                repeatCount="indefinite"
              />
            </circle>
          );
        })}
        {Object.entries(layout.positions).map(([slug, p]) => {
          const r = 4 + Math.min(8, p.degree * 1.2);
          const active = hoverId === slug;
          return (
            <g
              key={slug}
              transform={`translate(${p.x},${p.y})`}
              style={{ cursor: "pointer" }}
              onPointerEnter={(e) => {
                if (drag || pinchRef.current) return;
                if (e.pointerType === "touch") return;
                setHoverId(slug);
                const stage = ref.current;
                const target = e.currentTarget as SVGGElement;
                if (!stage) return;
                const stageRect = stage.getBoundingClientRect();
                const nodeRect = target.getBoundingClientRect();
                setTip({
                  show: true,
                  x: nodeRect.left - stageRect.left + nodeRect.width + 8,
                  y: nodeRect.top - stageRect.top - 28,
                  title: p.title,
                  type: p.type,
                });
              }}
              onPointerLeave={(e) => {
                if (e.pointerType === "touch") return;
                setHoverId(null);
                setTip({ show: false });
              }}
              onClick={(e) => {
                if (drag?.moved) {
                  e.stopPropagation();
                  return;
                }
                onOpen(slug);
              }}
            >
              <circle r={r * 2.5} fill="url(#nodeGlow)" opacity={active ? 0.9 : 0.4}>
                <animate
                  attributeName="r"
                  values={`${r * 2};${r * 3};${r * 2}`}
                  dur={`${2 + (slug.length % 3)}s`}
                  repeatCount="indefinite"
                />
              </circle>
              <circle
                r={r}
                fill={colorFor(p.type)}
                stroke={active ? "#fff" : colorFor(p.type)}
                strokeWidth={active ? 2 : 0}
                style={{
                  filter: `drop-shadow(0 0 ${active ? 8 : 4}px ${colorFor(p.type)})`,
                  transition: "all 200ms ease",
                }}
              />
              {active && (
                <text
                  x={r + 6}
                  y={3}
                  fill="#e8efff"
                  fontSize="9"
                  fontFamily="var(--font-mono)"
                >
                  {p.title}
                </text>
              )}
            </g>
          );
        })}
        </g>
      </svg>
      <div className="graph-controls">
        <div className="graph-legend">
          {presentTypes.map((t) => (
            <div className="item" key={t}>
              <span
                className="swatch"
                style={{
                  background: colorFor(t),
                  boxShadow: `0 0 6px ${colorFor(t)}`,
                }}
              />
              {t}
            </div>
          ))}
        </div>
        <div className="graph-legend">
          <div className="item">{index.entries.length} nodes</div>
          <div className="item">{layout.edges.length} edges</div>
          <div className="item">zoom · {Math.round(view.zoom * 100)}%</div>
        </div>
        <div className="graph-zoom">
          <button
            type="button"
            className="graph-zoom-btn"
            onClick={() => zoomBy(1.25)}
            aria-label="zoom in"
          >
            +
          </button>
          <button
            type="button"
            className="graph-zoom-btn"
            onClick={() => zoomBy(1 / 1.25)}
            aria-label="zoom out"
          >
            −
          </button>
          <button
            type="button"
            className="graph-zoom-btn"
            onClick={resetView}
            aria-label="reset view"
          >
            ⟳
          </button>
        </div>
      </div>
      {miniMap && (
        <div className="graph-mini-map">
          <svg
            viewBox={`0 0 ${layout.W} ${layout.H}`}
            width="100%"
            height="100%"
            preserveAspectRatio="xMidYMid meet"
          >
            {layout.edges.map((e, i) => {
              const a = layout.positions[e.a];
              const b = layout.positions[e.b];
              if (!a || !b) return null;
              return (
                <line
                  key={i}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke="rgba(96,165,250,0.25)"
                  strokeWidth="1"
                />
              );
            })}
            {Object.entries(layout.positions).map(([slug, p]) => (
              <circle
                key={slug}
                cx={p.x}
                cy={p.y}
                r="4"
                fill={colorFor(p.type)}
              />
            ))}
          </svg>
        </div>
      )}
      {tip.show && (
        <div className="graph-tooltip show" style={{ left: tip.x, top: tip.y }}>
          <div className="ttl">{tip.title}</div>
          <div className="meta">{tip.type}</div>
        </div>
      )}
    </div>
  );
}

// ===== Fullscreen Chat =====
type FCMessage = {
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
  time?: string;
};

type ToolCall = { name: string; args: string; result: string };

export function FullChat({
  index,
  onOpen,
}: {
  index: VaultIndex;
  onOpen: (id: string) => void;
}) {
  const [messages, setMessages] = useState<FCMessage[]>([
    {
      role: "assistant",
      content: `Vault carregado · ${index.entries.length} notas indexadas. Pergunta o que quiseres — eu cito as páginas que usar.`,
    },
  ]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [streamText, setStreamText] = useState("");
  const [streamCites, setStreamCites] = useState<Citation[]>([]);
  const [thinking, setThinking] = useState(false);
  const [toolCalls, setToolCalls] = useState<ToolCall[]>([]);
  const ref = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [messages, streamText, thinking, toolCalls]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const send = (text?: string) => {
    const t = (text || input).trim();
    if (!t || streaming) return;
    const newHistory: FCMessage[] = [
      ...messages,
      {
        role: "user",
        content: t,
        time: new Date().toLocaleTimeString().slice(0, 5),
      },
    ];
    setMessages(newHistory);
    setInput("");
    setStreaming(true);
    setStreamText("");
    setStreamCites([]);
    setThinking(true);
    setToolCalls([]);

    const ac = new AbortController();
    abortRef.current = ac;
    let acc = "";
    let cites: Citation[] = [];
    let errorText: string | null = null;

    void streamChat(
      t,
      newHistory.slice(0, -1).map((m) => ({ role: m.role, content: m.content })),
      {
        signal: ac.signal,
        onStatus: (s: ChatStatus) => {
          if (s.stage === "direct") {
            setToolCalls([
              {
                name: "router.classify",
                args: `"${t.slice(0, 60)}"`,
                result: "direct · skipping vault",
              },
            ]);
            setThinking(false);
          } else {
            setToolCalls([
              {
                name: "vault.search",
                args: `"${t.slice(0, 60)}"`,
                result: s.label || "querying vault…",
              },
            ]);
          }
        },
        onCitations: (c) => {
          cites = c;
          setStreamCites(c);
          setToolCalls((tc) => [
            ...tc,
            {
              name: "vault.context",
              args: `top-${c.length}`,
              result:
                c.length > 0
                  ? c.map((x) => x.title).join(" · ")
                  : "no matches",
            },
          ]);
          setThinking(false);
        },
        onDelta: (d) => {
          if (!acc) setThinking(false);
          acc += d;
          setStreamText(acc);
        },
        onError: (msg) => {
          errorText = msg;
        },
        onDone: () => {
          setMessages((m) => [
            ...m,
            {
              role: "assistant",
              content: errorText
                ? `[erro upstream] ${errorText}`
                : acc || "(sem resposta)",
              citations: cites,
              time: new Date().toLocaleTimeString().slice(0, 5),
            },
          ]);
          setStreamText("");
          setStreamCites([]);
          setThinking(false);
          setToolCalls([]);
          setStreaming(false);
        },
      },
    );
  };

  return (
    <div className="fc-stage">
      <div className="fc-header">
        <div className="fc-title">
          <span className="pulse" />
          Chat Mode
        </div>
        <div className="fc-model">
          <span className="badge">grounded · vault</span>
          <span>· {index.entries.length} notes</span>
          <span style={{ color: "var(--good)" }}>● ready</span>
        </div>
      </div>
      <div className="fc-messages" ref={ref}>
        {messages.map((m, i) => (
          <FCMessageItem key={i} msg={m} byId={index.byId} onOpen={onOpen} />
        ))}
        {(thinking || toolCalls.length > 0) && streaming && (
          <div className="fc-msg assistant">
            <div className="fc-msg-meta">
              <span className="role">brain</span>
              <span style={{ color: "var(--fg-3)" }}>· thinking</span>
            </div>
            <div className="fc-msg-body" style={{ padding: "12px 18px" }}>
              {thinking && (
                <div className="fc-thinking">
                  <span className="pulse-dots">
                    <span />
                    <span />
                    <span />
                  </span>
                  <span>scanning vault</span>
                </div>
              )}
              {toolCalls.map((tc, i) => (
                <div className="fc-tool-call" key={i}>
                  <div className="tool-name">
                    ▸ {tc.name}({tc.args})
                  </div>
                  <div className="tool-result">↳ {tc.result}</div>
                </div>
              ))}
            </div>
          </div>
        )}
        {streaming && (streamText || streamCites.length > 0) && (
          <FCStreaming
            text={streamText}
            citations={streamCites}
            byId={index.byId}
            onOpen={onOpen}
          />
        )}
      </div>
      <div className="fc-input-wrap">
        <textarea
          placeholder="Pergunta sobre teu vault…"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
        />
        <div className="fc-input-row">
          <span
            style={{
              fontFamily: "var(--font-mono)",
              fontSize: 10,
              color: "var(--fg-2)",
              letterSpacing: "0.1em",
            }}
          >
            <span
              className="ctx-pill"
              style={{
                padding: "3px 8px",
                border: "1px solid var(--line)",
                borderRadius: 3,
                marginRight: 6,
              }}
            >
              vault · {index.entries.length}
            </span>
            <span
              className="ctx-pill"
              style={{
                padding: "3px 8px",
                border: "1px solid var(--line)",
                borderRadius: 3,
              }}
            >
              web · off
            </span>
          </span>
          <button className="send" onClick={() => send()}>
            send  ↵
          </button>
        </div>
      </div>
    </div>
  );
}

function FCMessageItem({
  msg,
  byId,
  onOpen,
}: {
  msg: FCMessage;
  byId: Record<string, IndexEntry>;
  onOpen: (id: string) => void;
}) {
  const html = useMemo(
    () => (msg.role === "assistant" ? renderInlineSimple(msg.content) : null),
    [msg],
  );
  return (
    <div className={"fc-msg " + msg.role}>
      <div className="fc-msg-meta">
        <span className="role">{msg.role === "user" ? "alan" : "brain"}</span>
        <span style={{ color: "var(--fg-3)" }}>· {msg.time || "now"}</span>
      </div>
      <div className="fc-msg-body">
        {msg.role === "assistant" && html ? (
          <HtmlContent html={html} />
        ) : (
          msg.content
        )}
        {msg.citations && msg.citations.length > 0 && (
          <div className="msg-citations" style={{ marginTop: 10 }}>
            {msg.citations.map((c) => {
              const entry = byId[c.slug];
              return (
                <span
                  key={c.slug}
                  className="msg-citation"
                  onClick={() => entry && onOpen(c.slug)}
                >
                  ↳ {c.title || entry?.title || c.slug}
                </span>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function FCStreaming({
  text,
  citations,
  byId,
  onOpen,
}: {
  text: string;
  citations: Citation[];
  byId: Record<string, IndexEntry>;
  onOpen: (id: string) => void;
}) {
  const html = useMemo(() => renderInlineSimple(text || " "), [text]);
  return (
    <div className="fc-msg assistant streaming">
      <div className="fc-msg-meta">
        <span className="role">brain</span>
        <span style={{ color: "var(--fg-3)" }}>· streaming</span>
      </div>
      <div className="fc-msg-body">
        <HtmlContent html={html} />
        <span className="caret-blink" />
        {citations.length > 0 && (
          <div className="msg-citations" style={{ marginTop: 10 }}>
            {citations.map((c) => {
              const entry = byId[c.slug];
              return (
                <span
                  key={c.slug}
                  className="msg-citation"
                  onClick={() => entry && onOpen(c.slug)}
                >
                  ↳ {c.title || entry?.title || c.slug}
                </span>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ===== Tags page =====
export function TagsPage({
  index,
  onOpen,
}: {
  index: VaultIndex;
  onOpen: (id: string) => void;
}) {
  const tagsList = useMemo(
    () =>
      Object.entries(index.tags)
        .map(([t, ids]) => ({ t, ids }))
        .sort((a, b) => b.ids.length - a.ids.length),
    [index],
  );
  const [active, setActive] = useState<string | null>(tagsList[0]?.t || null);
  const filtered: IndexEntry[] = active
    ? (index.tags[active] || []).map((id) => index.byId[id]).filter(Boolean)
    : [];
  return (
    <div className="tags-page">
      <div className="tags-header">
        <div className="dashboard-greeting">// taxonomy</div>
        <h1 className="dashboard-title">
          <span className="accent">#</span>Tags
        </h1>
        <div className="dashboard-subtitle">
          {tagsList.length} tags · click to filter
        </div>
      </div>
      <div className="tags-grid">
        <div className="tags-list">
          <div className="tags-list-title">All Tags</div>
          {tagsList.map(({ t, ids }) => (
            <span
              key={t}
              className={"tag" + (active === t ? " active" : "")}
              onClick={() => setActive(t)}
            >
              {t}
              <span className="count">{ids.length}</span>
            </span>
          ))}
        </div>
        <div className="tags-results">
          {filtered.map((n) => (
            <div
              className="recent-card"
              key={n.slug}
              onClick={() => onOpen(n.slug)}
            >
              <div className="meta">
                <span className="type">{n.type}</span>
                <span>·</span>
                <span>{n.updated || "—"}</span>
              </div>
              <div className="ttl">{n.title}</div>
              <div className="excerpt">{n.excerpt}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ===== Command Palette =====
type CmdResult =
  | { kind: "page"; id: string; label: string; meta: string }
  | { kind: "note"; id: string; label: string; meta: string };

export function CommandPalette({
  index,
  open,
  onClose,
  onOpen,
  onGoto,
}: {
  index: VaultIndex;
  open: boolean;
  onClose: () => void;
  onOpen: (id: string) => void;
  onGoto: (page: string) => void;
}) {
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQ("");
      setIdx(0);
      window.setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);

  const results = useMemo<CmdResult[]>(() => {
    const all: CmdResult[] = [];
    const queryL = q.toLowerCase().trim();
    const pages: CmdResult[] = [
      { kind: "page", id: "dashboard", label: "Dashboard", meta: "go to" },
      { kind: "page", id: "graph", label: "Graph view", meta: "go to" },
      { kind: "page", id: "chat", label: "Chat", meta: "go to" },
      { kind: "page", id: "tags", label: "Tags", meta: "go to" },
    ];
    pages.forEach((p) => {
      if (!queryL || p.label.toLowerCase().includes(queryL)) all.push(p);
    });
    index.entries.forEach((n) => {
      if (
        !queryL ||
        n.title.toLowerCase().includes(queryL) ||
        (n.excerpt || "").toLowerCase().includes(queryL)
      ) {
        all.push({
          kind: "note",
          id: n.slug,
          label: n.title,
          meta: n.type,
        });
      }
    });
    return all.slice(0, 12);
  }, [q, index]);

  useEffect(() => {
    setIdx(0);
  }, [q]);

  const select = (r: CmdResult | undefined) => {
    if (!r) return;
    if (r.kind === "page") onGoto(r.id);
    else onOpen(r.id);
    onClose();
  };

  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      onClose();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setIdx((i) => Math.min(i + 1, results.length - 1));
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setIdx((i) => Math.max(i - 1, 0));
    }
    if (e.key === "Enter") {
      e.preventDefault();
      select(results[idx]);
    }
  };

  const highlight = (s: string) => {
    if (!q.trim()) return s;
    const re = new RegExp("(" + q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "ig");
    return s
      .split(re)
      .map((p, i) =>
        re.test(p) ? <mark key={i}>{p}</mark> : <span key={i}>{p}</span>,
      );
  };

  const grouped = useMemo(() => {
    const g: {
      page: (CmdResult & { _i: number })[];
      note: (CmdResult & { _i: number })[];
    } = {
      page: [],
      note: [],
    };
    results.forEach((r, i) => g[r.kind].push({ ...r, _i: i }));
    return g;
  }, [results]);

  return (
    <div className={"cmd-overlay" + (open ? " open" : "")} onClick={onClose}>
      <div className="cmd-palette" onClick={(e) => e.stopPropagation()}>
        <div className="cmd-input-row">
          <span className="arrow">▸</span>
          <input
            ref={inputRef}
            placeholder="Search vault, jump to page, run command…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={onKey}
          />
          <span className="esc">esc</span>
        </div>
        <div className="cmd-results">
          {grouped.page.length > 0 && <div className="cmd-group-label">Pages</div>}
          {grouped.page.map((r) => (
            <div
              key={r.kind + r.id}
              className={"cmd-result" + (idx === r._i ? " active" : "")}
              onClick={() => select(r)}
              onMouseEnter={() => setIdx(r._i)}
            >
              <span className="ico">▸</span>
              <span className="ttl">{highlight(r.label)}</span>
              <span className="meta">{r.meta}</span>
            </div>
          ))}
          {grouped.note.length > 0 && <div className="cmd-group-label">Notes</div>}
          {grouped.note.map((r) => (
            <div
              key={r.kind + r.id}
              className={"cmd-result" + (idx === r._i ? " active" : "")}
              onClick={() => select(r)}
              onMouseEnter={() => setIdx(r._i)}
            >
              <span className="ico">○</span>
              <span className="ttl">{highlight(r.label)}</span>
              <span className="meta">{r.meta}</span>
            </div>
          ))}
          {results.length === 0 && (
            <div
              style={{
                padding: "24px 16px",
                textAlign: "center",
                color: "var(--fg-3)",
                fontSize: 12,
              }}
            >
              No matches
            </div>
          )}
        </div>
        <div className="cmd-footer">
          <span>
            <kbd>↑↓</kbd> navigate
          </span>
          <span>
            <kbd>↵</kbd> open
          </span>
          <span>
            <kbd>esc</kbd> close
          </span>
        </div>
      </div>
    </div>
  );
}
