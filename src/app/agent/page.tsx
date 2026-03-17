"use client";

import { useState, useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import { ConfidenceBadge, RecommendationBadge } from "@/components/AgentBadge";
import { AuthPromptModal } from "@/components/AuthPromptModal";

interface AgentSettings {
  enabled: boolean;
  minEdge: number;
  minConfidence: "low" | "medium" | "high";
  maxBetSize: number;
  maxDailyBets: number;
  platforms: string[];
}

interface AgentAnalysis {
  id: string;
  estimatedProb: number;
  marketProb: number;
  edge: number;
  confidence: string;
  recommendation: string;
  rationale: string;
  keyFactors: string;
  betPlaced: boolean;
  createdAt: string;
  market: {
    title: string;
    platform: string;
    category: string;
  };
}

const EFFICIENCY_LABEL: Record<string, { label: string; color: string }> = {
  low:    { label: "Inefficient", color: "var(--accent-green)" },
  medium: { label: "Moderate",    color: "var(--accent-amber)" },
  high:   { label: "Efficient",   color: "var(--accent-red)" },
};

interface RunResult {
  marketsScanned: number;
  analysesRun: number;
  betsPlaced: number;
  totalWagered: number;
  durationMs: number;
  errors: string[];
  topDecisions: any[];
}

function timeAgo(date: string): string {
  const sec = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
  if (sec < 60) return `${sec}s ago`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
  return `${Math.floor(sec / 86400)}d ago`;
}

const PLATFORM_COLORS: Record<string, string> = {
  polymarket: "#60a5fa",
  kalshi: "#a78bfa",
  manifold: "#fbbf24",
};

export default function AgentPage() {
  const { data: session, status: sessionStatus } = useSession();
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [settings, setSettings] = useState<AgentSettings>({
    enabled: false,
    minEdge: 0.08,
    minConfidence: "medium",
    maxBetSize: 50,
    maxDailyBets: 10,
    platforms: ["polymarket", "kalshi", "manifold"],
  });
  const [analyses, setAnalyses] = useState<AgentAnalysis[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [dryRun, setDryRun] = useState(true);
  const [runResult, setRunResult] = useState<RunResult | null>(null);
  const [runError, setRunError] = useState("");
  const [error, setError] = useState("");
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [lastRun, setLastRun] = useState<{ time: string; status: "success" | "error"; analysesRun: number; errors: string[] } | null>(null);
  const [liveLog, setLiveLog] = useState<{ type: string; text: string; sub?: string; ts: number }[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const logContainerRef = useRef<HTMLDivElement | null>(null);
  const logEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => { loadData(); }, []);

  useEffect(() => {
    if (running) {
      setElapsed(0);
      timerRef.current = setInterval(() => setElapsed((e) => e + 1), 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [running]);

  useEffect(() => {
    const el = logContainerRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [liveLog]);

  async function loadData() {
    setLoading(true);
    try {
      const [logsRes, settingsRes] = await Promise.all([
        fetch("/api/agent/logs"),
        fetch("/api/agent/settings"),
      ]);
      if (logsRes.ok) {
        const data = await logsRes.json();
        setAnalyses(data.analyses || []);
        if (data.lastRun) {
          setLastRun({
            time: data.lastRun.createdAt,
            status: data.lastRun.errors ? "error" : "success",
            analysesRun: data.lastRun.analysesRun,
            errors: data.lastRun.errors ? [data.lastRun.errors] : [],
          });
        }
      }
      if (settingsRes.ok) {
        const data = await settingsRes.json();
        if (data.settings) {
          setSettings({
            enabled: data.settings.enabled,
            minEdge: data.settings.minEdge,
            minConfidence: data.settings.minConfidence,
            maxBetSize: data.settings.maxBetSize,
            maxDailyBets: data.settings.maxDailyBets,
            platforms: data.settings.platforms.split(","),
          });
        }
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }

  async function saveSettings() {
    if (!session) { setShowAuthModal(true); return; }
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/agent/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...settings, platforms: settings.platforms.join(",") }),
      });
      if (!res.ok) throw new Error("Failed to save settings");
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2000);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function runAgent() {
    if (!session) { setShowAuthModal(true); return; }
    setRunning(true);
    setRunError("");
    setRunResult(null);
    setLiveLog([]);

    const addLog = (type: string, text: string, sub?: string) =>
      setLiveLog((prev) => [...prev, { type, text, sub, ts: Date.now() }]);

    try {
      const res = await fetch("/api/agent/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dryRun }),
      });

      if (!res.ok || !res.body) {
        const err = await res.json().catch(() => ({ error: "Agent run failed" }));
        throw new Error(err.error || "Agent run failed");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let finalResult: RunResult | null = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const event = JSON.parse(line);
            if (event.type === "start") {
              addLog("info", `Found ${event.total} markets to analyze`);
            } else if (event.type === "analyzing") {
              if (event.index === 0) {
                addLog("info", event.market);
              } else {
                addLog("scanning", `[${event.index}/${event.total}] ${event.market}`, event.platform);
              }
            } else if (event.type === "decision") {
              const rec = event.recommendation;
              const edge = (event.edge * 100).toFixed(1);
              const sign = event.edge >= 0 ? "+" : "";
              const effLabel = event.categoryEfficiency === "low" ? "inefficient mkt" : event.categoryEfficiency === "high" ? "efficient mkt" : "moderate mkt";
              addLog(
                rec === "pass" ? "pass" : "bet",
                `${rec === "buy_yes" ? "BUY YES" : rec === "buy_no" ? "BUY NO" : "PASS"} · Edge ${sign}${edge}% · ${event.confidence} confidence · ${effLabel}`,
                event.baseRate ? `Base rate: ${event.baseRate}` : event.market
              );
            } else if (event.type === "bet_placed") {
              addLog("bet", `PLACED ${event.side} bet · ${event.amount} mana · ${event.platform}`, event.market);
            } else if (event.type === "error") {
              addLog("error", event.message, event.market || undefined);
            } else if (event.type === "done") {
              finalResult = event.result;
            }
          } catch {}
        }
      }

      if (finalResult) {
        setRunResult(finalResult);
        setLastRun({
          time: new Date().toISOString(),
          status: finalResult.errors?.length > 0 ? "error" : "success",
          analysesRun: finalResult.analysesRun,
          errors: finalResult.errors || [],
        });
        addLog("done", `Done — ${finalResult.analysesRun} markets analyzed in ${(finalResult.durationMs / 1000).toFixed(1)}s`);
        await loadData();
      }
    } catch (e: any) {
      setRunError(e.message);
      setLastRun({ time: new Date().toISOString(), status: "error", analysesRun: 0, errors: [e.message] });
    } finally {
      setRunning(false);
    }
  }

  function togglePlatform(platform: string) {
    setSettings((prev) => ({
      ...prev,
      platforms: prev.platforms.includes(platform)
        ? prev.platforms.filter((p) => p !== platform)
        : [...prev.platforms, platform],
    }));
  }

  type Status = "idle" | "running" | "success" | "error";
  const status: Status = running ? "running" : lastRun ? lastRun.status : "idle";

  const STATUS_CONFIG = {
    idle:    { label: "Idle",    dot: "var(--text-muted)",   bg: "rgba(255,255,255,0.03)", border: "var(--border-color)",              text: "var(--text-secondary)" },
    running: { label: "Running", dot: "var(--accent-purple)", bg: "rgba(139,92,246,0.08)", border: "rgba(139,92,246,0.3)",             text: "var(--accent-purple-light)" },
    success: { label: "Success", dot: "var(--accent-green)", bg: "rgba(52,211,153,0.06)",  border: "rgba(52,211,153,0.2)",             text: "var(--accent-green)" },
    error:   { label: "Error",   dot: "var(--accent-red)",   bg: "rgba(248,113,113,0.06)", border: "rgba(248,113,113,0.2)",            text: "var(--accent-red)" },
  };
  const sc = STATUS_CONFIG[status];

  const LOG_COLORS: Record<string, string> = {
    info:     "var(--text-muted)",
    scanning: "var(--text-primary)",
    bet:      "var(--accent-green)",
    pass:     "var(--text-muted)",
    error:    "var(--accent-red)",
    done:     "var(--accent-purple-light)",
  };
  const LOG_ICONS: Record<string, string> = {
    info: "·", scanning: "→", bet: "✓", pass: "–", error: "✗", done: "★",
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto">
      {showAuthModal && (
        <AuthPromptModal
          onClose={() => setShowAuthModal(false)}
          message="Sign in to run the AI agent and let it automatically find and place the best bets for you."
        />
      )}

      {/* Guest overlay — shown over the whole page when not signed in */}
      {!session && sessionStatus !== "loading" && (
        <div
          className="fixed inset-0 z-40 flex flex-col items-center justify-center"
          style={{ background: "rgba(10,10,20,0.85)", backdropFilter: "blur(8px)" }}
        >
          <div
            className="rounded-2xl p-10 text-center max-w-sm mx-4"
            style={{ background: "var(--bg-card)", border: "1px solid rgba(139,92,246,0.25)", boxShadow: "0 24px 80px rgba(0,0,0,0.6)" }}
          >
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center text-3xl mx-auto mb-5" style={{ background: "var(--gradient-purple)", boxShadow: "0 0 32px rgba(139,92,246,0.5)" }}>
              🧠
            </div>
            <h2 className="text-xl font-bold mb-2" style={{ color: "var(--text-primary)" }}>AI Agent</h2>
            <p className="text-sm mb-6 leading-relaxed" style={{ color: "var(--text-secondary)" }}>
              Sign in to access the autonomous AI agent that scans markets, analyzes opportunities, and places bets on your behalf.
            </p>
            <button
              onClick={() => setShowAuthModal(true)}
              className="w-full py-3 rounded-xl text-white font-semibold transition-all hover:-translate-y-0.5"
              style={{ background: "var(--gradient-purple)", boxShadow: "0 4px 20px rgba(139,92,246,0.4)" }}
            >
              ⚡ Sign In to Use Agent
            </button>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between mb-6 lg:mb-8">
        <div>
          <h1 className="text-2xl lg:text-3xl font-bold mb-1" style={{ color: "var(--text-primary)", letterSpacing: "-0.5px" }}>
            AI Agent
          </h1>
          <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
            Autonomous market analysis powered by Claude
          </p>
        </div>
        <div className="flex items-center gap-3">
          {/* Dry/Live toggle */}
          <div
            className="flex items-center gap-1 p-1 rounded-xl"
            style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)" }}
          >
            <button
              onClick={() => setDryRun(true)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all"
              style={
                dryRun
                  ? { background: "rgba(251,191,36,0.15)", color: "var(--accent-amber)", border: "1px solid rgba(251,191,36,0.3)" }
                  : { color: "var(--text-muted)", border: "1px solid transparent" }
              }
            >
              Dry Run
            </button>
            <button
              onClick={() => setDryRun(false)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all"
              style={
                !dryRun
                  ? { background: "rgba(52,211,153,0.15)", color: "var(--accent-green)", border: "1px solid rgba(52,211,153,0.3)" }
                  : { color: "var(--text-muted)", border: "1px solid transparent" }
              }
            >
              Live
            </button>
          </div>

          <button
            onClick={runAgent}
            disabled={running}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-sm text-white transition-all duration-200 disabled:opacity-60 hover:-translate-y-0.5"
            style={{
              background: "var(--gradient-purple)",
              boxShadow: "0 4px 16px rgba(139,92,246,0.35)",
            }}
          >
            {running ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Running...
              </>
            ) : (
              <>
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                  <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.4" />
                  <path d="M6.5 5.5L10.5 8L6.5 10.5V5.5Z" fill="currentColor" />
                </svg>
                {dryRun ? "Run (Dry)" : "Run Live"}
              </>
            )}
          </button>
        </div>
      </div>

      {/* Status bar */}
      <div
        className="flex items-center gap-4 p-4 rounded-2xl mb-6"
        style={{ background: sc.bg, border: `1px solid ${sc.border}` }}
      >
        <div className="relative flex items-center justify-center shrink-0">
          <div
            className="w-3 h-3 rounded-full"
            style={{
              background: sc.dot,
              boxShadow: status === "running" ? `0 0 10px ${sc.dot}` : "none",
            }}
          />
          {status === "running" && (
            <div
              className="absolute w-3 h-3 rounded-full animate-ping"
              style={{ background: sc.dot, opacity: 0.4 }}
            />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-sm font-semibold" style={{ color: sc.text }}>
              Agent {sc.label}
            </span>
            {status === "running" && (
              <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
                Analyzing markets... {elapsed}s elapsed
              </span>
            )}
            {status === "success" && lastRun && (
              <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
                {lastRun.analysesRun} markets analyzed · {timeAgo(lastRun.time)}
              </span>
            )}
            {status === "error" && lastRun && (
              <span className="text-xs truncate max-w-md" style={{ color: "var(--accent-red)" }}>
                {lastRun.errors[0]}
              </span>
            )}
          </div>
          {status === "running" && (
            <div
              className="mt-2 h-1 rounded-full overflow-hidden w-48"
              style={{ background: "rgba(255,255,255,0.06)" }}
            >
              <div
                className="h-full rounded-full transition-all duration-1000"
                style={{
                  width: `${Math.min((elapsed / 90) * 100, 95)}%`,
                  background: "var(--gradient-purple)",
                }}
              />
            </div>
          )}
        </div>

        {lastRun && status !== "running" && (
          <span className="text-xs shrink-0" style={{ color: "var(--text-muted)" }}>
            Last run: {new Date(lastRun.time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </span>
        )}
      </div>

      {/* Errors */}
      {runError && (
        <div
          className="mb-6 p-4 rounded-xl text-sm"
          style={{ background: "rgba(248,113,113,0.08)", border: "1px solid rgba(248,113,113,0.2)", color: "var(--accent-red)" }}
        >
          {runError}
        </div>
      )}
      {error && (
        <div
          className="mb-6 p-4 rounded-xl text-sm"
          style={{ background: "rgba(248,113,113,0.08)", border: "1px solid rgba(248,113,113,0.2)", color: "var(--accent-red)" }}
        >
          {error}
        </div>
      )}

      {/* Live log */}
      {liveLog.length > 0 && (
        <div
          className="mb-6 rounded-2xl overflow-hidden"
          style={{ background: "var(--bg-primary)", border: "1px solid var(--border-color)" }}
        >
          <div
            className="px-4 py-3 flex items-center gap-2"
            style={{ borderBottom: "1px solid var(--border-color)" }}
          >
            {running && (
              <div
                className="w-2 h-2 rounded-full animate-pulse"
                style={{ background: "var(--accent-purple)" }}
              />
            )}
            <span
              className="text-xs font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              {running ? "Live Activity" : "Last Run Log"}
            </span>
          </div>
          <div
            ref={logContainerRef}
            className="p-4 max-h-64 overflow-y-auto font-mono text-xs space-y-1"
          >
            {liveLog.map((entry, i) => (
              <div key={i} className="flex items-start gap-2">
                <span className="shrink-0 w-3 text-center" style={{ color: LOG_COLORS[entry.type] }}>
                  {LOG_ICONS[entry.type] || "·"}
                </span>
                <div className="min-w-0">
                  <span style={{ color: LOG_COLORS[entry.type] }}>{entry.text}</span>
                  {entry.sub && entry.type === "scanning" && (
                    <span className="ml-2" style={{ color: "var(--text-muted)" }}>
                      [{entry.sub}]
                    </span>
                  )}
                  {entry.sub && entry.type !== "scanning" && (
                    <div className="truncate" style={{ color: "var(--text-muted)" }}>
                      {entry.sub}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {running && (
              <div className="flex items-center gap-2" style={{ color: "var(--text-muted)" }}>
                <span className="w-3 text-center">·</span>
                <span className="animate-pulse">analyzing...</span>
              </div>
            )}
            <div ref={logEndRef} />
          </div>
        </div>
      )}

      {/* Run result */}
      {runResult && (
        <div
          className="mb-6 p-5 rounded-2xl"
          style={{
            background: "rgba(139,92,246,0.06)",
            border: "1px solid rgba(139,92,246,0.2)",
          }}
        >
          <div className="flex items-center gap-2 mb-4">
            <div className="w-2 h-2 rounded-full" style={{ background: "var(--accent-purple)" }} />
            <span className="text-sm font-semibold" style={{ color: "var(--accent-purple-light)" }}>
              {dryRun ? "Dry Run" : "Live Run"} Complete ({(runResult.durationMs / 1000).toFixed(1)}s)
            </span>
          </div>
          <div className="grid grid-cols-4 gap-4">
            <RunStat label="Markets Scanned" value={runResult.marketsScanned} />
            <RunStat label="Analyses Run" value={runResult.analysesRun} />
            <RunStat label={dryRun ? "Would Bet" : "Bets Placed"} value={runResult.betsPlaced} />
            <RunStat label={dryRun ? "Would Wager" : "Total Wagered"} value={`${runResult.totalWagered.toFixed(0)} M`} />
          </div>
          {runResult.errors.length > 0 && (
            <div
              className="mt-3 pt-3"
              style={{ borderTop: "1px solid rgba(139,92,246,0.15)" }}
            >
              <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
                {runResult.errors.length} error(s) encountered
              </p>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Settings */}
        <div className="lg:col-span-1">
          <div
            className="rounded-2xl overflow-hidden"
            style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)" }}
          >
            <div
              className="px-5 py-4"
              style={{ borderBottom: "1px solid var(--border-color)" }}
            >
              <h2 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
                Agent Settings
              </h2>
            </div>
            <div className="p-5 space-y-5">
              {/* Enable toggle */}
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>
                    Auto-Trade
                  </p>
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                    Place real bets automatically
                  </p>
                </div>
                <button
                  onClick={() => setSettings((p) => ({ ...p, enabled: !p.enabled }))}
                  className="relative w-11 h-6 rounded-full transition-all duration-200"
                  style={{ background: settings.enabled ? "var(--accent-purple)" : "rgba(255,255,255,0.08)" }}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform duration-200 ${
                      settings.enabled ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>

              {/* Min Edge */}
              <div>
                <label className="block text-xs mb-1.5" style={{ color: "var(--text-secondary)" }}>
                  Min Edge ({(settings.minEdge * 100).toFixed(0)}%)
                </label>
                <input
                  type="range"
                  min={0.02}
                  max={0.3}
                  step={0.01}
                  value={settings.minEdge}
                  onChange={(e) => setSettings((p) => ({ ...p, minEdge: Number(e.target.value) }))}
                  className="w-full"
                  style={{ accentColor: "var(--accent-purple)" }}
                />
                <div className="flex justify-between text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                  <span>2%</span><span>30%</span>
                </div>
              </div>

              {/* Min Confidence */}
              <div>
                <label className="block text-xs mb-1.5" style={{ color: "var(--text-secondary)" }}>
                  Min Confidence
                </label>
                <div className="flex gap-2">
                  {(["low", "medium", "high"] as const).map((c) => (
                    <button
                      key={c}
                      onClick={() => setSettings((p) => ({ ...p, minConfidence: c }))}
                      className="flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all capitalize"
                      style={
                        settings.minConfidence === c
                          ? {
                              background:
                                c === "low"
                                  ? "rgba(136,136,168,0.15)"
                                  : c === "medium"
                                  ? "rgba(251,191,36,0.15)"
                                  : "rgba(52,211,153,0.15)",
                              color:
                                c === "low"
                                  ? "var(--text-secondary)"
                                  : c === "medium"
                                  ? "var(--accent-amber)"
                                  : "var(--accent-green)",
                              border: `1px solid ${c === "low" ? "rgba(136,136,168,0.3)" : c === "medium" ? "rgba(251,191,36,0.3)" : "rgba(52,211,153,0.3)"}`,
                            }
                          : {
                              background: "rgba(255,255,255,0.03)",
                              color: "var(--text-muted)",
                              border: "1px solid var(--border-color)",
                            }
                      }
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>

              {/* Max Bet Size */}
              <div>
                <label className="block text-xs mb-1.5" style={{ color: "var(--text-secondary)" }}>
                  Max Bet Size (${settings.maxBetSize})
                </label>
                <input
                  type="range"
                  min={5}
                  max={500}
                  step={5}
                  value={settings.maxBetSize}
                  onChange={(e) => setSettings((p) => ({ ...p, maxBetSize: Number(e.target.value) }))}
                  className="w-full"
                  style={{ accentColor: "var(--accent-purple)" }}
                />
                <div className="flex justify-between text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                  <span>$5</span><span>$500</span>
                </div>
              </div>

              {/* Max Daily Bets */}
              <div>
                <label className="block text-xs mb-1.5" style={{ color: "var(--text-secondary)" }}>
                  Max Daily Bets ({settings.maxDailyBets})
                </label>
                <input
                  type="range"
                  min={1}
                  max={50}
                  step={1}
                  value={settings.maxDailyBets}
                  onChange={(e) => setSettings((p) => ({ ...p, maxDailyBets: Number(e.target.value) }))}
                  className="w-full"
                  style={{ accentColor: "var(--accent-purple)" }}
                />
                <div className="flex justify-between text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                  <span>1</span><span>50</span>
                </div>
              </div>

              {/* Platforms */}
              <div>
                <label className="block text-xs mb-2" style={{ color: "var(--text-secondary)" }}>
                  Platforms
                </label>
                <div className="space-y-2">
                  {(["polymarket", "kalshi", "manifold"] as const).map((p) => {
                    const isChecked = settings.platforms.includes(p);
                    const color = PLATFORM_COLORS[p];
                    return (
                      <button
                        key={p}
                        onClick={() => togglePlatform(p)}
                        className="w-full flex items-center gap-3 px-3 py-2 rounded-xl transition-all text-left"
                        style={
                          isChecked
                            ? { background: `${color}10`, border: `1px solid ${color}30` }
                            : { background: "rgba(255,255,255,0.03)", border: "1px solid var(--border-color)" }
                        }
                      >
                        <div
                          className="w-4 h-4 rounded flex items-center justify-center shrink-0"
                          style={isChecked ? { background: color } : { border: `1.5px solid var(--border-color)` }}
                        >
                          {isChecked && (
                            <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                              <path d="M2 5L4 7L8 3" stroke="var(--bg-primary)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          )}
                        </div>
                        <span
                          className="text-xs font-semibold capitalize"
                          style={{ color: isChecked ? color : "var(--text-secondary)" }}
                        >
                          {p}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Save */}
              <button
                onClick={saveSettings}
                disabled={saving}
                className="w-full py-2.5 rounded-xl text-sm font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 disabled:opacity-60"
                style={{
                  background: saveSuccess ? "rgba(52,211,153,0.2)" : "var(--gradient-purple)",
                  boxShadow: saveSuccess ? "none" : "0 4px 16px rgba(139,92,246,0.3)",
                  color: saveSuccess ? "var(--accent-green)" : "white",
                }}
              >
                {saving ? "Saving..." : saveSuccess ? "✓ Saved!" : "Save Settings"}
              </button>
            </div>
          </div>
        </div>

        {/* Decisions log */}
        <div className="lg:col-span-2">
          <div
            className="rounded-2xl overflow-hidden"
            style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)" }}
          >
            <div
              className="px-5 py-4 flex items-center justify-between"
              style={{ borderBottom: "1px solid var(--border-color)" }}
            >
              <h2 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
                Recent Decisions
              </h2>
              <span
                className="text-xs px-2 py-1 rounded-lg"
                style={{ color: "var(--text-secondary)", background: "rgba(255,255,255,0.04)" }}
              >
                {analyses.length}
              </span>
            </div>

            {loading ? (
              <div className="p-5 space-y-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-16 rounded-xl animate-pulse"
                    style={{ background: "var(--bg-input)" }}
                  />
                ))}
              </div>
            ) : analyses.length === 0 ? (
              <div className="px-5 py-12 text-center text-sm" style={{ color: "var(--text-muted)" }}>
                No analyses yet. Click "Run (Dry)" to analyze markets.
              </div>
            ) : (
              <div>
                {analyses.map((a) => {
                  const isExpanded = expandedId === a.id;
                  const keyFactors = (() => {
                    try { return JSON.parse(a.keyFactors); }
                    catch { return [a.keyFactors]; }
                  })();
                  const platColor = PLATFORM_COLORS[a.market.platform] || "#8888a8";
                  const effInfo = EFFICIENCY_LABEL[(a as any).categoryEfficiency] || EFFICIENCY_LABEL.medium;

                  return (
                    <div
                      key={a.id}
                      className="transition-colors"
                      style={{ borderBottom: "1px solid rgba(255,255,255,0.03)" }}
                      onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.background = "rgba(139,92,246,0.04)")}
                      onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.background = "")}
                    >
                      <button
                        onClick={() => setExpandedId(isExpanded ? null : a.id)}
                        className="w-full text-left px-5 py-4"
                      >
                        <div className="flex items-start justify-between gap-3 mb-2">
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1 flex-wrap">
                              <span
                                className="text-xs font-semibold px-1.5 py-0.5 rounded"
                                style={{ color: platColor, background: `${platColor}18` }}
                              >
                                {a.market.platform}
                              </span>
                              <RecommendationBadge recommendation={a.recommendation as any} />
                            </div>
                            <p className="text-sm line-clamp-1" style={{ color: "var(--text-primary)" }}>
                              {a.market.title}
                            </p>
                          </div>
                          <svg
                            width="14" height="14" viewBox="0 0 14 14" fill="none"
                            className={`shrink-0 mt-1 transition-transform ${isExpanded ? "rotate-180" : ""}`}
                            style={{ color: "var(--text-muted)" }}
                          >
                            <path d="M3 5L7 9L11 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </div>
                        <div className="flex items-center gap-3 flex-wrap">
                          <ConfidenceBadge confidence={a.confidence as any} />
                          <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
                            Edge{" "}
                            <span style={{ color: a.edge >= 0 ? "var(--accent-green)" : "var(--accent-red)" }}>
                              {a.edge >= 0 ? "+" : ""}
                              {(a.edge * 100).toFixed(1)}%
                            </span>
                          </span>
                          <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
                            Market {(a.marketProb * 100).toFixed(0)}% · Agent {(a.estimatedProb * 100).toFixed(0)}%
                          </span>
                          <span className="text-xs ml-auto" style={{ color: "var(--text-muted)" }}>
                            {timeAgo(a.createdAt)}
                          </span>
                        </div>
                      </button>

                      {isExpanded && (
                        <div
                          className="px-5 pb-4"
                          style={{ borderTop: "1px solid rgba(255,255,255,0.03)" }}
                        >
                          <div className="pt-3 space-y-3">
                            {/* Probability breakdown */}
                            <div
                              className="flex items-center gap-4 p-3 rounded-xl text-xs"
                              style={{ background: "var(--bg-primary)" }}
                            >
                              <div className="text-center">
                                <p className="mb-0.5" style={{ color: "var(--text-muted)" }}>Market</p>
                                <p className="font-bold" style={{ color: "var(--text-primary)" }}>
                                  {(a.marketProb * 100).toFixed(0)}%
                                </p>
                              </div>
                              <div style={{ color: "var(--text-muted)" }}>→</div>
                              <div className="text-center">
                                <p className="mb-0.5" style={{ color: "var(--text-muted)" }}>Agent</p>
                                <p className="font-bold" style={{ color: "var(--accent-purple-light)" }}>
                                  {(a.estimatedProb * 100).toFixed(0)}%
                                </p>
                              </div>
                              <div style={{ color: "var(--text-muted)" }}>→</div>
                              <div className="text-center">
                                <p className="mb-0.5" style={{ color: "var(--text-muted)" }}>Edge</p>
                                <p className="font-bold" style={{ color: a.edge >= 0 ? "var(--accent-green)" : "var(--accent-red)" }}>
                                  {a.edge >= 0 ? "+" : ""}{(a.edge * 100).toFixed(1)}%
                                </p>
                              </div>
                              <div className="ml-auto text-center">
                                <p className="mb-0.5" style={{ color: "var(--text-muted)" }}>Mkt Efficiency</p>
                                <p className="font-semibold" style={{ color: effInfo.color }}>
                                  {effInfo.label}
                                </p>
                              </div>
                            </div>

                            {/* Rationale */}
                            <div>
                              <p
                                className="text-xs mb-1 uppercase tracking-wider"
                                style={{ color: "var(--text-muted)" }}
                              >
                                Reasoning
                              </p>
                              <p className="text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                                {a.rationale}
                              </p>
                            </div>

                            {/* Key Factors */}
                            {keyFactors.length > 0 && (
                              <div>
                                <p
                                  className="text-xs mb-1.5 uppercase tracking-wider"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  Key Factors
                                </p>
                                <ul className="space-y-1">
                                  {keyFactors.map((factor: string, i: number) => (
                                    <li
                                      key={i}
                                      className="flex items-start gap-2 text-sm"
                                      style={{ color: "var(--text-secondary)" }}
                                    >
                                      <span
                                        className="mt-0.5 shrink-0"
                                        style={{ color: "var(--accent-purple-light)" }}
                                      >
                                        →
                                      </span>
                                      {factor}
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function RunStat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="text-center">
      <p className="text-xl font-bold" style={{ color: "var(--accent-purple-light)" }}>{value}</p>
      <p className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>{label}</p>
    </div>
  );
}
