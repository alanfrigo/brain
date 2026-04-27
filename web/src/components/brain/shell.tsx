"use client";

import {
  CSSProperties,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Citation,
  IndexEntry,
  NoteType,
  VaultIndex,
} from "./data";
import { renderInlineSimple } from "./markdown";
import { HtmlContent } from "./html-content";

// ===== Animated background (particles) =====
type Particle = {
  id: number;
  x0: string;
  x1: string;
  dur: string;
  delay: string;
  op: number;
};

export function AnimatedBackground({ enabled = true }: { enabled?: boolean }) {
  const particles = useMemo<Particle[]>(
    () =>
      Array.from({ length: 28 }, (_, i) => ({
        id: i,
        x0: Math.random() * 100 + "vw",
        x1: Math.random() * 100 - 20 + "vw",
        dur: 15 + Math.random() * 25 + "s",
        delay: -Math.random() * 30 + "s",
        op: 0.3 + Math.random() * 0.5,
      })),
    [],
  );

  if (!enabled) return <div className="bg-stage" style={{ opacity: 0.3 }} />;

  return (
    <div className="bg-stage">
      <div className="bg-particles">
        {particles.map((p) => (
          <div
            key={p.id}
            className="bg-particle"
            style={
              {
                "--x0": p.x0,
                "--x1": p.x1,
                "--dur": p.dur,
                "--delay": p.delay,
                "--maxOpacity": p.op,
              } as CSSProperties
            }
          />
        ))}
      </div>
      <div className="bg-scanlines" />
    </div>
  );
}

// ===== Sidebar =====
const SECTION_META: { key: NoteType; label: string; icon: string }[] = [
  { key: "area", label: "Areas", icon: "◆" },
  { key: "concept", label: "Concepts", icon: "○" },
  { key: "entity", label: "Entities", icon: "◇" },
  { key: "daily", label: "Daily", icon: "▸" },
  { key: "source", label: "Sources", icon: "▤" },
];

export function Sidebar({
  index,
  activeId,
  onOpen,
  onCmdK,
}: {
  index: VaultIndex;
  activeId: string | null;
  onOpen: (id: string) => void;
  onCmdK: () => void;
}) {
  const [collapsedSec, setCollapsedSec] = useState<Record<string, boolean>>({});
  const groups = useMemo(() => {
    const g: Record<string, IndexEntry[]> = {};
    SECTION_META.forEach((s) => (g[s.key] = []));
    index.entries.forEach((n) => {
      if (g[n.type]) g[n.type].push(n);
    });
    Object.keys(g).forEach((k) =>
      g[k].sort((a, b) => a.title.localeCompare(b.title)),
    );
    return g;
  }, [index]);

  const tog = (k: string) =>
    setCollapsedSec((s) => ({ ...s, [k]: !s[k] }));

  return (
    <div className="sidebar">
      <div className="sidebar-header">
        <span>Vault · Alan</span>
        <span style={{ color: "var(--neon-3)" }}>{index.entries.length}</span>
      </div>
      <div className="sidebar-search" onClick={onCmdK}>
        <span style={{ color: "var(--neon)" }}>⌕</span>
        <span>Search or jump…</span>
        <span className="key">⌘K</span>
      </div>
      <div className="sidebar-tree">
        {SECTION_META.map((s) => {
          const items = groups[s.key] || [];
          if (items.length === 0) return null;
          return (
            <div
              key={s.key}
              className={"tree-section" + (collapsedSec[s.key] ? " collapsed" : "")}
            >
              <div className="tree-section-label" onClick={() => tog(s.key)}>
                <span className="caret">▾</span>
                <span>{s.label}</span>
                <span style={{ marginLeft: "auto", color: "var(--fg-3)" }}>
                  {items.length}
                </span>
              </div>
              <div className="tree-list">
                {items.map((n) => (
                  <div
                    key={n.slug}
                    className={"tree-item" + (activeId === n.slug ? " active" : "")}
                    onClick={() => onOpen(n.slug)}
                  >
                    <span className="icon">{s.icon}</span>
                    <span className="label">{n.title}</span>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ===== SSE chat client =====
export type ChatStatus = {
  stage: "direct" | "retrieve";
  label: string;
};

type SseEvent =
  | { type: "citations"; citations: Citation[] }
  | { type: "delta"; text: string }
  | { type: "status"; stage: "direct" | "retrieve"; label: string }
  | { type: "done" }
  | { type: "error"; detail?: string; status?: number };

export async function streamChat(
  q: string,
  history: { role: "user" | "assistant"; content: string }[],
  handlers: {
    onCitations?: (c: Citation[]) => void;
    onDelta?: (text: string) => void;
    onStatus?: (status: ChatStatus) => void;
    onDone?: () => void;
    onError?: (msg: string) => void;
    signal?: AbortSignal;
  },
): Promise<void> {
  let resp: Response;
  try {
    resp = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ q, history }),
      signal: handlers.signal,
    });
  } catch (e) {
    handlers.onError?.(`network: ${(e as Error).message}`);
    handlers.onDone?.();
    return;
  }
  if (!resp.ok || !resp.body) {
    handlers.onError?.(`upstream: ${resp.status}`);
    handlers.onDone?.();
    return;
  }
  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  // SSE events come as `data: {...}\n\n` blocks. Buffer across chunk boundaries.
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let sep: number;
    while ((sep = buffer.indexOf("\n\n")) !== -1) {
      const block = buffer.slice(0, sep);
      buffer = buffer.slice(sep + 2);
      const dataLine = block
        .split("\n")
        .map((l) => l.replace(/^data:\s?/, ""))
        .join("\n")
        .trim();
      if (!dataLine) continue;
      let evt: SseEvent;
      try {
        evt = JSON.parse(dataLine) as SseEvent;
      } catch {
        continue;
      }
      if (evt.type === "citations") handlers.onCitations?.(evt.citations);
      else if (evt.type === "delta") handlers.onDelta?.(evt.text);
      else if (evt.type === "status")
        handlers.onStatus?.({ stage: evt.stage, label: evt.label });
      else if (evt.type === "error")
        handlers.onError?.(evt.detail || `error ${evt.status ?? ""}`.trim());
      else if (evt.type === "done") {
        handlers.onDone?.();
        return;
      }
    }
  }
  handlers.onDone?.();
}

// ===== Side chat panel =====
type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  citations?: Citation[];
};

export function ChatPanel({
  contextNoteTitle,
  index,
  onOpen,
}: {
  contextNoteTitle: string | null;
  index: VaultIndex;
  onOpen: (id: string) => void;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content:
        "Conectado ao vault. Pergunta o que quiseres — eu busco nas tuas notas e respondo com citações.",
    },
  ]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [streamText, setStreamText] = useState("");
  const [streamCites, setStreamCites] = useState<Citation[]>([]);
  const messagesRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (messagesRef.current)
      messagesRef.current.scrollTop = messagesRef.current.scrollHeight;
  }, [messages, streamText]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const send = (text?: string) => {
    const t = (text || input).trim();
    if (!t || streaming) return;
    const newHistory: ChatMessage[] = [...messages, { role: "user", content: t }];
    setMessages(newHistory);
    setInput("");
    setStreaming(true);
    setStreamText("");
    setStreamCites([]);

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
        onCitations: (c) => {
          cites = c;
          setStreamCites(c);
        },
        onDelta: (d) => {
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
                ? `[erro] ${errorText}`
                : acc || "(sem resposta)",
              citations: cites,
            },
          ]);
          setStreamText("");
          setStreamCites([]);
          setStreaming(false);
        },
      },
    );
  };

  return (
    <div className="chat">
      <div className="chat-header">
        <div className="title">
          <span className="dot" /> Brain · Chat
        </div>
        <div className="ctx">
          {contextNoteTitle ? `ctx: ${contextNoteTitle}` : "ctx: vault"}
        </div>
      </div>
      <div className="chat-messages" ref={messagesRef}>
        {messages.map((m, i) => (
          <ChatMessageItem
            key={i}
            msg={m}
            byId={index.byId}
            onOpen={onOpen}
          />
        ))}
        {streaming && (
          <StreamingMessage
            text={streamText}
            citations={streamCites}
            byId={index.byId}
            onOpen={onOpen}
          />
        )}
      </div>
      <div className="chat-suggestions">
        <div
          className="chat-suggestion"
          onClick={() => send("Resuma os conceitos centrais do meu vault")}
        >
          Resuma os conceitos centrais do meu vault
        </div>
        <div
          className="chat-suggestion"
          onClick={() => send("O que mudou nas últimas notas diárias?")}
        >
          O que mudou nas últimas notas diárias?
        </div>
      </div>
      <div className="chat-input-wrap">
        <div className="chat-input">
          <textarea
            placeholder="Ask your brain…"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
          />
          <div className="chat-input-actions">
            <span className={"ctx-pill" + (contextNoteTitle ? " active" : "")}>
              {contextNoteTitle ? "+ note" : "vault"}
            </span>
            <span className="ctx-pill">
              {index.entries.length} notes
            </span>
            <button className="send" onClick={() => send()}>
              send ↵
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ChatMessageItem({
  msg,
  byId,
  onOpen,
}: {
  msg: ChatMessage;
  byId: Record<string, IndexEntry>;
  onOpen: (id: string) => void;
}) {
  const html = useMemo(
    () => (msg.role === "assistant" ? renderInlineSimple(msg.content) : null),
    [msg],
  );
  return (
    <div className={"msg " + msg.role}>
      <div className="msg-meta">
        <span className="role">{msg.role === "user" ? "alan@brain" : "brain"}</span>
        <span>·</span>
        <span style={{ color: "var(--fg-3)" }}>
          {msg.role === "assistant" ? "claude" : "input"}
        </span>
      </div>
      <div className="msg-body">
        {msg.role === "assistant" && html ? (
          <HtmlContent html={html} />
        ) : (
          msg.content
        )}
        {msg.citations && msg.citations.length > 0 && (
          <div className="msg-citations">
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

function StreamingMessage({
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
    <div className="msg assistant streaming">
      <div className="msg-meta">
        <span className="role">brain</span>
        <span>·</span>
        <span style={{ color: "var(--fg-3)" }}>streaming…</span>
      </div>
      <div className="msg-body">
        <HtmlContent html={html} />
        <span className="caret-blink" />
        {citations.length > 0 && (
          <div className="msg-citations">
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
