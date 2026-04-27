"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { fetchStats, type VaultStats } from "./data";

const ASCII_LOGO = [
  "╔══════════════════════════════════════════════════╗",
  "║                                                  ║",
  "║   ██████╗ ██████╗  █████╗ ██╗███╗   ██╗          ║",
  "║   ██╔══██╗██╔══██╗██╔══██╗██║████╗  ██║          ║",
  "║   ██████╔╝██████╔╝███████║██║██╔██╗ ██║          ║",
  "║   ██╔══██╗██╔══██╗██╔══██║██║██║╚██╗██║          ║",
  "║   ██████╔╝██║  ██║██║  ██║██║██║ ╚████║          ║",
  "║   ╚═════╝ ╚═╝  ╚═╝╚═╝  ╚═╝╚═╝╚═╝  ╚═══╝          ║",
  "║                                                  ║",
  "║              · s e c o n d   b r a i n ·         ║",
  "║                  v 0 . 4 . 2  ·  n e o n         ║",
  "║                                                  ║",
  "╚══════════════════════════════════════════════════╝",
];

type LogTone = "good" | "warn" | "danger" | "neon-2";
type LogEntry = { t: string; c: LogTone; m: string; time: string };

function buildAmbientLog(s: VaultStats | null): { t: string; c: LogTone; m: string }[] {
  if (!s) {
    return [
      { t: "[ OK ]", c: "good", m: "auth-gate · ready" },
      { t: "[WARN]", c: "warn", m: "vault stats unreachable · falling back" },
      { t: "[INFO]", c: "neon-2", m: "claude · standing by" },
      { t: "[WARN]", c: "warn", m: "session expired · re-auth required" },
    ];
  }
  return [
    { t: "[ OK ]", c: "good", m: "auth-gate · ready" },
    {
      t: "[INFO]",
      c: "neon-2",
      m: `loading vault index … ${s.notes} notes · ${s.areas.length} areas`,
    },
    { t: "[ OK ]", c: "good", m: `bm25 retriever · ${s.tags} tags · warm` },
    {
      t: "[INFO]",
      c: "neon-2",
      m: `graph manifold · ${s.notes} nodes · ${s.edges} edges`,
    },
    { t: "[ OK ]", c: "good", m: "claude · standing by · openrouter" },
    { t: "[WARN]", c: "warn", m: "session expired · re-auth required" },
  ];
}

const BOOT_LOG: { t: string; c: LogTone; m: string }[] = [
  { t: "[ OK ]", c: "good", m: "github · token verified · scope:read:user" },
  { t: "[INFO]", c: "neon-2", m: "identity · github.com/alan · ssh-ed25519:SHA256:K9q…" },
  { t: "[ OK ]", c: "good", m: "vault decrypt · age-x25519 · 312ms" },
  { t: "[ OK ]", c: "good", m: "loading 17 notes from /vault/alan" },
  { t: "[INFO]", c: "neon-2", m: "indexing wikilinks … 41 edges resolved" },
  { t: "[INFO]", c: "neon-2", m: "indexing tags … 28 unique" },
  { t: "[ OK ]", c: "good", m: "embeddings hot · cosine sim ready" },
  { t: "[INFO]", c: "neon-2", m: "spawning claude-haiku-4.5 worker · pid=4127" },
  { t: "[ OK ]", c: "good", m: "graph manifold computed · spectral layout" },
  { t: "[ OK ]", c: "good", m: "memory stream · agent-curated · ready" },
  { t: "[ OK ]", c: "good", m: "all systems nominal · entering brain ▸▸▸" },
];

type Stage = "idle" | "scanning" | "booting" | "done";

function stamp(): string {
  const d = new Date();
  return [d.getHours(), d.getMinutes(), d.getSeconds()]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}

export default function Login({ onAuth }: { onAuth?: () => void }) {
  const [stage, setStage] = useState<Stage>("idle");
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [hover, setHover] = useState(false);
  const [progress, setProgress] = useState(0);
  const logRef = useRef<HTMLDivElement>(null);
  const [scanLine, setScanLine] = useState(0);
  // Static timestamp for the footer so server and client first paint match.
  // (Date.toISOString() at render time differs between SSR and hydration.)
  const [now, setNow] = useState<string>("0000-00-00 00:00:00");
  const [stats, setStats] = useState<VaultStats | null>(null);

  // Mark body so the brain CSS scope (overflow-locked layout, fonts) activates.
  useEffect(() => {
    document.body.dataset.brain = "true";
    return () => {
      delete document.body.dataset.brain;
    };
  }, []);

  // Live footer clock (client-only).
  useEffect(() => {
    const tick = () =>
      setNow(new Date().toISOString().slice(0, 19).replace("T", " "));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Real vault stats (unauth /api/stats endpoint).
  useEffect(() => {
    let cancelled = false;
    fetchStats().then((s) => {
      if (!cancelled) setStats(s);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Ambient log — rolls in slowly while idle. Re-rolls when stats arrive so
  // the visible counts come from the live /api/stats response, not placeholders.
  useEffect(() => {
    if (stage !== "idle") return;
    const lines = buildAmbientLog(stats);
    let i = 0;
    setLogs([]);
    const id = window.setInterval(() => {
      if (i >= lines.length) {
        window.clearInterval(id);
        return;
      }
      const entry = lines[i];
      setLogs((l) => [...l, { ...entry, time: stamp() }]);
      i++;
    }, 380);
    return () => window.clearInterval(id);
  }, [stage, stats]);

  // Scan line pulse during scanning.
  useEffect(() => {
    if (stage !== "scanning") return;
    let i = 0;
    const id = window.setInterval(() => {
      setScanLine((s) => s + 1);
      i++;
      if (i > 24) window.clearInterval(id);
    }, 80);
    return () => window.clearInterval(id);
  }, [stage]);

  // Boot sequence.
  useEffect(() => {
    if (stage !== "booting") return;
    let i = 0;
    setLogs([]);
    setProgress(0);
    const id = window.setInterval(() => {
      if (i >= BOOT_LOG.length) {
        window.clearInterval(id);
        setProgress(100);
        window.setTimeout(() => {
          setStage("done");
          onAuth?.();
        }, 600);
        return;
      }
      const entry = BOOT_LOG[i];
      setLogs((l) => [...l, { ...entry, time: stamp() }]);
      setProgress(Math.round(((i + 1) / BOOT_LOG.length) * 100));
      i++;
    }, 240);
    return () => window.clearInterval(id);
  }, [stage, onAuth]);

  // Auto-scroll log.
  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [logs]);

  const handleAuth = useCallback(() => {
    if (stage !== "idle") return;
    setStage("scanning");
    window.setTimeout(() => setStage("booting"), 1400);
  }, [stage]);

  const cls = (c: LogTone) => `tok-${c}`;

  return (
    <div className={"login-stage stage-" + stage}>
      <div className="login-bg">
        <div className="login-grid"></div>
        <div className="login-vignette"></div>
      </div>

      <div className="login-wrap">
        {/* LEFT: identity / brand */}
        <div className="login-left">
          <pre className="login-ascii">{ASCII_LOGO.join("\n")}</pre>
          <div className="login-tagline">
            <span className="ts">// second brain · agentic vault · grounded chat</span>
          </div>
          <div className="login-meta-row">
            <span className="meta-cell">
              <span className="meta-label">build</span>
              <span className="meta-value">0.4.2 · neon</span>
            </span>
            <span className="meta-cell">
              <span className="meta-label">commit</span>
              <span className="meta-value">7f3a9c1</span>
            </span>
            <span className="meta-cell">
              <span className="meta-label">env</span>
              <span className="meta-value">prod · us-east</span>
            </span>
          </div>

          <div className="sys-status">
            <div className="sys-status-title">
              <span style={{ color: "var(--neon-3)" }}>▸</span>
              SYSTEM STATUS
              <span className="status-dot live" />
              <span
                style={{
                  marginLeft: "auto",
                  color: "var(--fg-3)",
                  fontSize: 9,
                }}
              >
                refresh · 3s
              </span>
            </div>
            <div className="sys-grid">
              <SysCell label="auth · gate" value="online" tone="good" sub="github" />
              <SysCell
                label="vault · primary"
                value={stats ? "online" : "offline"}
                tone={stats ? "good" : "warn"}
                sub={stats ? `${stats.notes} notes` : "unreachable"}
              />
              <SysCell
                label="bm25 · retriever"
                value={stats ? "online" : "offline"}
                tone={stats ? "good" : "warn"}
                sub={stats ? `${stats.tags} tags` : "—"}
              />
              <SysCell
                label="graph · manifold"
                value={stats ? "online" : "offline"}
                tone={stats ? "good" : "warn"}
                sub={stats ? `${stats.edges} edges` : "—"}
              />
              <SysCell
                label="claude · openrouter"
                value="online"
                tone="good"
                sub="grounded"
              />
              <SysCell
                label="vector · chroma"
                value={stats?.vector?.online ? "online" : "offline"}
                tone={stats?.vector?.online ? "good" : "warn"}
                sub={
                  stats?.vector?.online
                    ? `${stats.vector.chunks} chunks`
                    : "bm25 fallback"
                }
              />
            </div>
          </div>
        </div>

        {/* RIGHT: auth + log */}
        <div className="login-right">
          <div className="login-card">
            <div className="login-card-header">
              <span className="dot-row">
                <span className="dot d1" />
                <span className="dot d2" />
                <span className="dot d3" />
              </span>
              <span className="card-id">/auth/gate · 0x7f3a9c1</span>
              <span className="card-status">
                {stage === "idle" && (
                  <>
                    <span className="dot live" /> awaiting credentials
                  </>
                )}
                {stage === "scanning" && (
                  <>
                    <span className="dot scan" /> scanning identity
                  </>
                )}
                {stage === "booting" && (
                  <>
                    <span className="dot live" /> booting vault
                  </>
                )}
                {stage === "done" && (
                  <>
                    <span className="dot live" /> redirecting
                  </>
                )}
              </span>
            </div>

            <div className="login-card-body">
              {stage === "idle" && (
                <>
                  <div className="login-prompt">
                    <span className="caret-prompt">▸</span>
                    <span className="login-prompt-text">
                      authenticate to continue
                    </span>
                  </div>
                  <div className="login-explain">
                    Brain é cofre privado. Auth via GitHub OAuth. Token nunca toca o
                    disco — só verificação de identidade pra deriving a chave de
                    descrip<wbr />tografia local do vault.
                  </div>

                  <button
                    className={"gh-btn" + (hover ? " hot" : "")}
                    onMouseEnter={() => setHover(true)}
                    onMouseLeave={() => setHover(false)}
                    onClick={handleAuth}
                  >
                    <span className="gh-btn-glow" />
                    <span className="gh-btn-content">
                      <svg
                        width="20"
                        height="20"
                        viewBox="0 0 24 24"
                        fill="currentColor"
                        aria-hidden="true"
                      >
                        <path d="M12 0C5.37 0 0 5.37 0 12c0 5.3 3.44 9.8 8.21 11.39.6.11.82-.26.82-.58 0-.29-.01-1.04-.02-2.05-3.34.72-4.04-1.61-4.04-1.61-.55-1.39-1.34-1.76-1.34-1.76-1.09-.74.08-.73.08-.73 1.21.09 1.84 1.24 1.84 1.24 1.07 1.84 2.81 1.31 3.5 1 .11-.78.42-1.31.76-1.61-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.13-.3-.54-1.52.12-3.18 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 016 0c2.29-1.55 3.3-1.23 3.3-1.23.66 1.66.25 2.88.12 3.18.77.84 1.24 1.91 1.24 3.22 0 4.61-2.81 5.62-5.49 5.92.43.37.81 1.1.81 2.22 0 1.6-.01 2.89-.01 3.28 0 .32.22.7.83.58A12 12 0 0024 12c0-6.63-5.37-12-12-12z" />
                      </svg>
                      <span>Continue with GitHub</span>
                      <span className="gh-arrow">→</span>
                    </span>
                  </button>

                  <div className="auth-meta">
                    <span>
                      <span className="key">scope</span> read:user · public_repo
                    </span>
                    <span>
                      <span className="key">redirect</span> /auth/callback
                    </span>
                    <span>
                      <span className="key">crypto</span> ed25519 · age-x25519
                    </span>
                  </div>

                  <div className="oauth-disclaimer">
                    <span style={{ color: "var(--neon-3)" }}>i</span>
                    Apenas teu username e key fingerprint. Nada de leitura de repos
                    privados, nada de write-access. Auditável em{" "}
                    <code>github.com/settings/applications</code>.
                  </div>
                </>
              )}

              {stage === "scanning" && (
                <div className="scan-stage">
                  <div className="scan-header">
                    <span className="scan-tag">SCANNING</span>
                    <span style={{ color: "var(--fg-2)" }}>
                      github.com/
                      <span style={{ color: "var(--neon-3)" }}>resolving…</span>
                    </span>
                  </div>
                  <ScanGrid line={scanLine} />
                  <div className="scan-status-list">
                    <ScanRow show={scanLine > 2} ok>
                      token · received
                    </ScanRow>
                    <ScanRow show={scanLine > 6} ok>
                      oauth handshake · 200 ok
                    </ScanRow>
                    <ScanRow show={scanLine > 11} ok>
                      identity · github.com/alan
                    </ScanRow>
                    <ScanRow show={scanLine > 16} ok>
                      fingerprint · SHA256:K9q…
                    </ScanRow>
                    <ScanRow show={scanLine > 22} ok>
                      vault key · derived locally
                    </ScanRow>
                  </div>
                </div>
              )}

              {(stage === "booting" || stage === "done") && (
                <div className="boot-stage">
                  <div className="boot-header">
                    <span className="boot-tag">BOOTING VAULT</span>
                    <span style={{ color: "var(--fg-2)" }}>{progress}%</span>
                  </div>
                  <div className="boot-progress">
                    <div
                      className="boot-progress-bar"
                      style={{ width: progress + "%" }}
                    />
                    <div className="boot-progress-shimmer" />
                  </div>
                  <div className="boot-progress-trail">
                    {Array.from({ length: 40 }).map((_, i) => (
                      <span
                        key={i}
                        className={
                          "trail-cell " +
                          ((i / 40) * 100 < progress ? "on" : "")
                        }
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* TERMINAL LOG */}
          <div className="login-log">
            <div className="login-log-header">
              <span className="log-prompt">$</span>
              <span style={{ color: "var(--fg-2)" }}>
                tail -f /var/log/brain/auth.log
              </span>
              <span
                style={{
                  marginLeft: "auto",
                  color: "var(--fg-3)",
                  fontSize: 9,
                }}
              >
                {logs.length} lines
              </span>
            </div>
            <div className="login-log-body" ref={logRef}>
              {logs.map((l, i) => (
                <div className="log-line" key={i}>
                  <span className="log-time">{l.time}</span>
                  <span className={"log-tag " + cls(l.c)}>{l.t}</span>
                  <span className="log-msg">{l.m}</span>
                </div>
              ))}
              {(stage === "idle" || stage === "booting") && (
                <div className="log-line">
                  <span className="log-time">{stamp()}</span>
                  <span className="log-tag tok-neon-2">[····]</span>
                  <span className="log-msg">
                    {stage === "idle" ? "waiting for user" : "processing"}
                    <span className="caret-blink" />
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="login-footer">
        <span>alan.brain · v0.4.2</span>
        <span>·</span>
        <span>session encrypted · age-x25519</span>
        <span>·</span>
        <span>tty/0 · {now}Z</span>
      </div>
    </div>
  );
}

function SysCell({
  label,
  value,
  tone,
  sub,
}: {
  label: string;
  value: string;
  tone: "good" | "warn" | "danger";
  sub: string;
}) {
  return (
    <div className={"sys-cell tone-" + tone}>
      <div className="sys-cell-label">{label}</div>
      <div className="sys-cell-value">
        <span className={"sys-cell-dot tone-" + tone} />
        {value}
      </div>
      <div className="sys-cell-sub">{sub}</div>
    </div>
  );
}

function ScanRow({
  show,
  ok,
  children,
}: {
  show: boolean;
  ok: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className={"scan-row" + (show ? " show" : "")}>
      <span className={"scan-row-mark " + (ok ? "ok" : "")}>
        {ok ? "✓" : "·"}
      </span>
      <span>{children}</span>
    </div>
  );
}

function ScanGrid({ line }: { line: number }) {
  const cells = useMemo(() => {
    const arr: { r: number; c: number; key: number }[] = [];
    for (let r = 0; r < 6; r++)
      for (let c = 0; c < 8; c++) arr.push({ r, c, key: r * 8 + c });
    return arr;
  }, []);
  return (
    <div className="scan-grid">
      {cells.map((cell) => {
        const lit = cell.r + cell.c <= line / 2;
        return (
          <div
            key={cell.key}
            className={"scan-grid-cell" + (lit ? " on" : "")}
          />
        );
      })}
      <div
        className="scan-line"
        style={{ transform: `translateY(${(line / 24) * 100}%)` }}
      />
    </div>
  );
}
