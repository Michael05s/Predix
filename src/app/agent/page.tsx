"use client";

import { useState, useEffect, useRef } from "react";
import { ConfidenceBadge, RecommendationBadge } from "@/components/AgentBadge";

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
  low:    { label: "Inefficient", color: "#4fffb0" },
  medium: { label: "Moderate",    color: "#f59e0b" },
  high:   { label: "Efficient",   color: "#ff6b6b" },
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
  polymarket: "#5ae0d3",
  kalshi: "#6c8eff",
  manifold: "#ff9f4a",
};

export default function AgentPage() {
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

  useEffect(() => {
    loadData();
  }, []);

  // Elapsed timer while running
  useEffect(() => {
    if (running) {
      setElapsed(0);
      timerRef.current = setInterval(() => setElapsed((e) => e + 1), 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [running]);

  // Auto-scroll log container (not the page)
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
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/agent/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...settings,
          platforms: settings.platforms.join(","),
        }),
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
                addLog("info", event.market); // "Fetching markets..."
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

  // Determine status
  type Status = "idle" | "running" | "success" | "error";
  const status: Status = running ? "running" : lastRun ? lastRun.status : "idle";

  const STATUS_CONFIG = {
    idle:    { label: "Idle",    dot: "#8892a4", bg: "rgba(136,146,164,0.08)", border: "rgba(136,146,164,0.2)",  text: "#8892a4" },
    running: { label: "Running", dot: "#4fffb0", bg: "rgba(79,255,176,0.08)",  border: "rgba(79,255,176,0.25)",  text: "#4fffb0" },
    success: { label: "Success", dot: "#4fffb0", bg: "rgba(79,255,176,0.08)",  border: "rgba(79,255,176,0.25)",  text: "#4fffb0" },
    error:   { label: "Error",   dot: "#ff6b6b", bg: "rgba(255,107,107,0.08)", border: "rgba(255,107,107,0.25)", text: "#ff6b6b" },
  };
  const sc = STATUS_CONFIG[status];

  return (
    <div className="p-8 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-[#e8ecf4] mb-1">AI Agent</h1>
          <p className="text-[#8892a4] text-sm">Autonomous market analysis powered by Claude</p>
        </div>
        <div className="flex items-center gap-3">
          {/* Dry/Live toggle */}
          <div className="flex items-center gap-2 px-3 py-2 bg-[#0e1117] border border-[#1e2535] rounded-xl">
            <span className="text-xs text-[#8892a4]">Mode:</span>
            <button
              onClick={() => setDryRun(true)}
              className="px-2.5 py-1 rounded-lg text-xs font-semibold transition-all"
              style={dryRun ? { background: "rgba(245,158,11,0.15)", color: "#f59e0b", border: "1px solid rgba(245,158,11,0.3)" } : { color: "#4a5568" }}
            >
              Dry Run
            </button>
            <button
              onClick={() => setDryRun(false)}
              className="px-2.5 py-1 rounded-lg text-xs font-semibold transition-all"
              style={!dryRun ? { background: "rgba(79,255,176,0.15)", color: "#4fffb0", border: "1px solid rgba(79,255,176,0.3)" } : { color: "#4a5568" }}
            >
              Live
            </button>
          </div>

          <button
            onClick={runAgent}
            disabled={running}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-sm transition-all duration-150 disabled:opacity-60"
            style={!dryRun
              ? { background: "rgba(79,255,176,0.2)", color: "#4fffb0", border: "1px solid rgba(79,255,176,0.4)" }
              : { background: "rgba(245,158,11,0.12)", color: "#f59e0b", border: "1px solid rgba(245,158,11,0.25)" }
            }
          >
            {running ? (
              <>
                <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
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
        className="flex items-center gap-4 p-4 rounded-2xl mb-6 border"
        style={{ background: sc.bg, borderColor: sc.border }}
      >
        {/* Dot */}
        <div className="relative flex items-center justify-center shrink-0">
          <div
            className="w-3 h-3 rounded-full"
            style={{ background: sc.dot, boxShadow: status === "running" ? `0 0 8px ${sc.dot}` : "none" }}
          />
          {status === "running" && (
            <div
              className="absolute w-3 h-3 rounded-full animate-ping"
              style={{ background: sc.dot, opacity: 0.4 }}
            />
          )}
        </div>

        {/* Label + detail */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-sm font-semibold" style={{ color: sc.text }}>
              Agent {sc.label}
            </span>
            {status === "running" && (
              <span className="text-xs text-[#8892a4]">
                Analyzing markets... {elapsed}s elapsed
              </span>
            )}
            {status === "success" && lastRun && (
              <span className="text-xs text-[#8892a4]">
                {lastRun.analysesRun} markets analyzed · {timeAgo(lastRun.time)}
              </span>
            )}
            {status === "error" && lastRun && (
              <span className="text-xs text-[#ff6b6b] truncate max-w-md">
                {lastRun.errors[0]}
              </span>
            )}
          </div>
          {status === "running" && (
            <div className="mt-2 h-1 bg-[#1e2535] rounded-full overflow-hidden w-48">
              <div
                className="h-full rounded-full bg-[#4fffb0] transition-all duration-1000"
                style={{ width: `${Math.min((elapsed / 90) * 100, 95)}%` }}
              />
            </div>
          )}
        </div>

        {/* Last run time for non-running states */}
        {lastRun && status !== "running" && (
          <span className="text-xs text-[#4a5568] shrink-0">
            Last run: {new Date(lastRun.time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </span>
        )}
      </div>

      {/* Run error */}
      {runError && (
        <div className="mb-6 p-4 bg-[rgba(255,107,107,0.08)] border border-[rgba(255,107,107,0.2)] rounded-xl text-[#ff6b6b] text-sm">
          {runError}
        </div>
      )}

      {/* Settings/form error */}
      {error && (
        <div className="mb-6 p-4 bg-[rgba(255,107,107,0.08)] border border-[rgba(255,107,107,0.2)] rounded-xl text-[#ff6b6b] text-sm">
          {error}
        </div>
      )}

      {/* Live activity log */}
      {liveLog.length > 0 && (
        <div className="mb-6 bg-[#080a0f] border border-[#1e2535] rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#1e2535] flex items-center gap-2">
            {running && <div className="w-2 h-2 rounded-full bg-[#4fffb0] animate-pulse" />}
            <span className="text-xs font-semibold text-[#8892a4] uppercase tracking-wider">
              {running ? "Live Activity" : "Last Run Log"}
            </span>
          </div>
          <div ref={logContainerRef} className="p-3 max-h-64 overflow-y-auto font-mono text-xs space-y-1">
            {liveLog.map((entry, i) => {
              const colors: Record<string, string> = {
                info:     "#8892a4",
                scanning: "#e8ecf4",
                bet:      "#4fffb0",
                pass:     "#4a5568",
                error:    "#ff6b6b",
                done:     "#4fffb0",
              };
              const icons: Record<string, string> = {
                info:     "·",
                scanning: "→",
                bet:      "✓",
                pass:     "–",
                error:    "✗",
                done:     "★",
              };
              return (
                <div key={i} className="flex items-start gap-2">
                  <span className="shrink-0 w-3 text-center" style={{ color: colors[entry.type] }}>
                    {icons[entry.type] || "·"}
                  </span>
                  <div className="min-w-0">
                    <span style={{ color: colors[entry.type] }}>{entry.text}</span>
                    {entry.sub && entry.type === "scanning" && (
                      <span className="ml-2 text-[#4a5568]">
                        [{PLATFORM_COLORS[entry.sub] ? entry.sub : entry.sub}]
                      </span>
                    )}
                    {entry.sub && entry.type !== "scanning" && (
                      <div className="text-[#4a5568] truncate">{entry.sub}</div>
                    )}
                  </div>
                </div>
              );
            })}
            {running && (
              <div className="flex items-center gap-2 text-[#4a5568]">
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
        <div className="mb-6 p-5 bg-[rgba(79,255,176,0.06)] border border-[rgba(79,255,176,0.2)] rounded-2xl">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-2 h-2 bg-[#4fffb0] rounded-full" />
            <span className="text-sm font-semibold text-[#4fffb0]">
              {dryRun ? "Dry Run" : "Live Run"} Complete ({(runResult.durationMs / 1000).toFixed(1)}s)
            </span>
          </div>
          <div className="grid grid-cols-4 gap-4">
            <RunStat label="Markets Scanned" value={runResult.marketsScanned} />
            <RunStat label="Analyses Run" value={runResult.analysesRun} />
            <RunStat label={dryRun ? "Would Bet" : "Bets Placed"} value={runResult.betsPlaced} />
            <RunStat label={dryRun ? "Would Wager" : "Total Wagered"} value={`${runResult.totalWagered.toFixed(0)} mana`} />
          </div>
          {runResult.errors.length > 0 && (
            <div className="mt-3 pt-3 border-t border-[rgba(79,255,176,0.15)]">
              <p className="text-xs text-[#8892a4]">{runResult.errors.length} error(s) encountered</p>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Settings panel */}
        <div className="lg:col-span-1">
          <div className="bg-[#0e1117] border border-[#1e2535] rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#1e2535]">
              <h2 className="text-sm font-semibold text-[#e8ecf4]">Agent Settings</h2>
            </div>
            <div className="p-5 space-y-5">
              {/* Enable toggle */}
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-[#e8ecf4]">Auto-Trade</p>
                  <p className="text-xs text-[#4a5568]">Place real bets automatically</p>
                </div>
                <button
                  onClick={() => setSettings((p) => ({ ...p, enabled: !p.enabled }))}
                  className={`relative w-11 h-6 rounded-full transition-all duration-200 ${
                    settings.enabled ? "bg-[#4fffb0]" : "bg-[#1e2535]"
                  }`}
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
                <label className="block text-xs text-[#8892a4] mb-1.5">
                  Min Edge ({(settings.minEdge * 100).toFixed(0)}%)
                </label>
                <input
                  type="range"
                  min={0.02}
                  max={0.3}
                  step={0.01}
                  value={settings.minEdge}
                  onChange={(e) => setSettings((p) => ({ ...p, minEdge: Number(e.target.value) }))}
                  className="w-full accent-[#4fffb0]"
                />
                <div className="flex justify-between text-xs text-[#4a5568] mt-0.5">
                  <span>2%</span><span>30%</span>
                </div>
              </div>

              {/* Min Confidence */}
              <div>
                <label className="block text-xs text-[#8892a4] mb-1.5">Min Confidence</label>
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
                                c === "low" ? "rgba(136,146,164,0.2)" : c === "medium" ? "rgba(245,158,11,0.15)" : "rgba(79,255,176,0.15)",
                              color: c === "low" ? "#8892a4" : c === "medium" ? "#f59e0b" : "#4fffb0",
                              border: `1px solid ${c === "low" ? "#8892a4" : c === "medium" ? "#f59e0b" : "#4fffb0"}40`,
                            }
                          : { background: "#141920", color: "#4a5568", border: "1px solid #1e2535" }
                      }
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>

              {/* Max Bet Size */}
              <div>
                <label className="block text-xs text-[#8892a4] mb-1.5">
                  Max Bet Size (${settings.maxBetSize})
                </label>
                <input
                  type="range"
                  min={5}
                  max={500}
                  step={5}
                  value={settings.maxBetSize}
                  onChange={(e) => setSettings((p) => ({ ...p, maxBetSize: Number(e.target.value) }))}
                  className="w-full accent-[#4fffb0]"
                />
                <div className="flex justify-between text-xs text-[#4a5568] mt-0.5">
                  <span>$5</span><span>$500</span>
                </div>
              </div>

              {/* Max Daily Bets */}
              <div>
                <label className="block text-xs text-[#8892a4] mb-1.5">
                  Max Daily Bets ({settings.maxDailyBets})
                </label>
                <input
                  type="range"
                  min={1}
                  max={50}
                  step={1}
                  value={settings.maxDailyBets}
                  onChange={(e) => setSettings((p) => ({ ...p, maxDailyBets: Number(e.target.value) }))}
                  className="w-full accent-[#4fffb0]"
                />
                <div className="flex justify-between text-xs text-[#4a5568] mt-0.5">
                  <span>1</span><span>50</span>
                </div>
              </div>

              {/* Platforms */}
              <div>
                <label className="block text-xs text-[#8892a4] mb-2">Platforms</label>
                <div className="space-y-2">
                  {(["polymarket", "kalshi", "manifold"] as const).map((p) => {
                    const isChecked = settings.platforms.includes(p);
                    const color = PLATFORM_COLORS[p];
                    return (
                      <button
                        key={p}
                        onClick={() => togglePlatform(p)}
                        className="w-full flex items-center gap-3 px-3 py-2 rounded-lg transition-all text-left"
                        style={
                          isChecked
                            ? { background: `${color}12`, border: `1px solid ${color}30` }
                            : { background: "#141920", border: "1px solid #1e2535" }
                        }
                      >
                        <div
                          className="w-4 h-4 rounded flex items-center justify-center shrink-0"
                          style={isChecked ? { background: color } : { border: "1.5px solid #1e2535" }}
                        >
                          {isChecked && (
                            <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
                              <path d="M2 5L4 7L8 3" stroke="#080a0f" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                          )}
                        </div>
                        <span
                          className="text-xs font-semibold capitalize"
                          style={{ color: isChecked ? color : "#8892a4" }}
                        >
                          {p}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Save button */}
              <button
                onClick={saveSettings}
                disabled={saving}
                className="w-full py-2.5 rounded-xl text-sm font-semibold transition-all"
                style={{
                  background: saveSuccess ? "rgba(79,255,176,0.15)" : "#4fffb0",
                  color: saveSuccess ? "#4fffb0" : "#080a0f",
                }}
              >
                {saving ? "Saving..." : saveSuccess ? "Saved!" : "Save Settings"}
              </button>
            </div>
          </div>
        </div>

        {/* Decisions log */}
        <div className="lg:col-span-2">
          <div className="bg-[#0e1117] border border-[#1e2535] rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#1e2535] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#e8ecf4]">Recent Decisions</h2>
              <span className="text-xs text-[#8892a4] bg-[#141920] px-2 py-1 rounded-lg">
                {analyses.length}
              </span>
            </div>

            {loading ? (
              <div className="p-5 space-y-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-16 bg-[#141920] rounded-xl animate-pulse" />
                ))}
              </div>
            ) : analyses.length === 0 ? (
              <div className="px-5 py-12 text-center text-[#4a5568] text-sm">
                No analyses yet. Click "Run Now (Dry Run)" to analyze markets.
              </div>
            ) : (
              <div className="divide-y divide-[#1e2535]">
                {analyses.map((a) => {
                  const isExpanded = expandedId === a.id;
                  const keyFactors = (() => {
                    try { return JSON.parse(a.keyFactors); }
                    catch { return [a.keyFactors]; }
                  })();
                  const platColor = PLATFORM_COLORS[a.market.platform] || "#8892a4";
                  const effInfo = EFFICIENCY_LABEL[(a as any).categoryEfficiency] || EFFICIENCY_LABEL.medium;

                  return (
                    <div key={a.id} className="hover:bg-[#141920] transition-colors">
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
                            <p className="text-sm text-[#e8ecf4] line-clamp-1">{a.market.title}</p>
                          </div>
                          <svg
                            width="14"
                            height="14"
                            viewBox="0 0 14 14"
                            fill="none"
                            className={`shrink-0 mt-1 text-[#4a5568] transition-transform ${isExpanded ? "rotate-180" : ""}`}
                          >
                            <path d="M3 5L7 9L11 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </div>
                        <div className="flex items-center gap-3 flex-wrap">
                          <ConfidenceBadge confidence={a.confidence as any} />
                          <span className="text-xs text-[#8892a4]">
                            Edge{" "}
                            <span className={a.edge >= 0 ? "text-[#4fffb0]" : "text-[#ff6b6b]"}>
                              {a.edge >= 0 ? "+" : ""}
                              {(a.edge * 100).toFixed(1)}%
                            </span>
                          </span>
                          <span className="text-xs text-[#8892a4]">
                            Market {(a.marketProb * 100).toFixed(0)}% · Agent {(a.estimatedProb * 100).toFixed(0)}%
                          </span>
                          <span className="text-xs text-[#4a5568] ml-auto">{timeAgo(a.createdAt)}</span>
                        </div>
                      </button>

                      {isExpanded && (
                        <div className="px-5 pb-4 border-t border-[#151c28]">
                          <div className="pt-3 space-y-3">

                            {/* Probability breakdown */}
                            <div className="flex items-center gap-4 p-3 bg-[#080a0f] rounded-xl text-xs">
                              <div className="text-center">
                                <p className="text-[#4a5568] mb-0.5">Market</p>
                                <p className="font-bold text-[#e8ecf4]">{(a.marketProb * 100).toFixed(0)}%</p>
                              </div>
                              <div className="text-[#4a5568]">→</div>
                              <div className="text-center">
                                <p className="text-[#4a5568] mb-0.5">Agent</p>
                                <p className="font-bold text-[#4fffb0]">{(a.estimatedProb * 100).toFixed(0)}%</p>
                              </div>
                              <div className="text-[#4a5568]">→</div>
                              <div className="text-center">
                                <p className="text-[#4a5568] mb-0.5">Edge</p>
                                <p className="font-bold" style={{ color: a.edge >= 0 ? "#4fffb0" : "#ff6b6b" }}>
                                  {a.edge >= 0 ? "+" : ""}{(a.edge * 100).toFixed(1)}%
                                </p>
                              </div>
                              <div className="ml-auto text-center">
                                <p className="text-[#4a5568] mb-0.5">Mkt Efficiency</p>
                                <p className="font-semibold" style={{ color: effInfo.color }}>{effInfo.label}</p>
                              </div>
                            </div>

                            {/* Rationale */}
                            <div>
                              <p className="text-xs text-[#4a5568] mb-1 uppercase tracking-wider">Reasoning</p>
                              <p className="text-sm text-[#8892a4] leading-relaxed">{a.rationale}</p>
                            </div>

                            {/* Key Factors */}
                            {keyFactors.length > 0 && (
                              <div>
                                <p className="text-xs text-[#4a5568] mb-1.5 uppercase tracking-wider">Key Factors</p>
                                <ul className="space-y-1">
                                  {keyFactors.map((factor: string, i: number) => (
                                    <li key={i} className="flex items-start gap-2 text-sm text-[#8892a4]">
                                      <span className="text-[#4fffb0] mt-0.5 shrink-0">→</span>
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
      <p className="text-xl font-bold text-[#4fffb0]">{value}</p>
      <p className="text-xs text-[#8892a4] mt-0.5">{label}</p>
    </div>
  );
}
