"use client";

import { useState } from "react";

interface MarketCardProps {
  id: string;
  platform: "polymarket" | "kalshi" | "manifold";
  title: string;
  category: string;
  yesPrice: number;
  volume: number;
  liquidity: number;
  closeDate: string;
  sourceUrl?: string;
  onBet?: (marketId: string, side: "yes" | "no", amount: number) => void;
}

const PLATFORM_COLORS: Record<string, string> = {
  polymarket: "#60a5fa",
  kalshi: "#a78bfa",
  manifold: "#fbbf24",
};

function formatVolume(v: number): string {
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `$${(v / 1_000).toFixed(0)}K`;
  return `$${v.toFixed(0)}`;
}

function daysLeft(closeDate: string): number {
  return Math.max(0, Math.round((new Date(closeDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24)));
}

export function MarketCard({
  id,
  platform,
  title,
  category,
  yesPrice,
  volume,
  closeDate,
  sourceUrl,
  onBet,
}: MarketCardProps) {
  const [betAmount, setBetAmount] = useState(10);
  const [showBetPanel, setShowBetPanel] = useState(false);
  const days = daysLeft(closeDate);
  const platColor = PLATFORM_COLORS[platform] || "#8888a8";
  const yesPercent = Math.round(yesPrice * 100);
  const noPercent = 100 - yesPercent;

  return (
    <div
      className="rounded-2xl p-5 flex flex-col gap-4 transition-all duration-200 cursor-default group relative overflow-hidden"
      style={{
        background: "var(--bg-card)",
        border: "1px solid var(--border-color)",
      }}
      onMouseEnter={(e) => {
        const el = e.currentTarget as HTMLElement;
        el.style.borderColor = "rgba(139,92,246,0.2)";
        el.style.transform = "translateY(-3px)";
        el.style.boxShadow = "var(--shadow-glow)";
      }}
      onMouseLeave={(e) => {
        const el = e.currentTarget as HTMLElement;
        el.style.borderColor = "";
        el.style.transform = "";
        el.style.boxShadow = "";
      }}
    >
      {/* Gradient overlay on hover */}
      <div
        className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none"
        style={{ background: "var(--gradient-card)" }}
      />

      <div className="relative z-10 flex flex-col gap-4">
        {/* Header */}
        <div className="flex items-start gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-2 flex-wrap">
              <span
                className="text-xs font-semibold px-2 py-0.5 rounded-full capitalize"
                style={{
                  color: platColor,
                  background: `${platColor}20`,
                }}
              >
                {platform}
              </span>
              <span
                className="text-xs px-2 py-0.5 rounded-full capitalize"
                style={{ color: "var(--text-muted)", background: "rgba(255,255,255,0.04)" }}
              >
                {category}
              </span>
            </div>
            {sourceUrl ? (
              <a
                href={sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-medium line-clamp-2 leading-snug transition-colors"
                style={{ color: "var(--text-primary)" }}
                onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.color = "var(--accent-purple-light)")}
                onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.color = "var(--text-primary)")}
              >
                {title}
              </a>
            ) : (
              <p className="text-sm font-medium line-clamp-2 leading-snug" style={{ color: "var(--text-primary)" }}>
                {title}
              </p>
            )}
          </div>
        </div>

        {/* Probability bar */}
        <div>
          <div className="flex justify-between items-center mb-1.5">
            <span className="text-xs font-semibold" style={{ color: "var(--accent-green)" }}>
              YES {yesPercent}%
            </span>
            <span className="text-xs font-semibold" style={{ color: "var(--accent-red)" }}>
              NO {noPercent}%
            </span>
          </div>
          <div className="h-1.5 rounded-full overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
            <div
              className="h-full rounded-full"
              style={{
                width: `${yesPercent}%`,
                background: "linear-gradient(90deg, #34d399, #10b981)",
              }}
            />
          </div>
        </div>

        {/* Stats */}
        <div className="flex items-center justify-between text-xs">
          <span>
            <span style={{ color: "var(--text-muted)" }}>Vol </span>
            <span className="font-medium" style={{ color: "var(--text-primary)" }}>
              {formatVolume(volume)}
            </span>
          </span>
          <span>
            <span style={{ color: "var(--text-muted)" }}>Closes in </span>
            <span
              className="font-medium"
              style={{
                color:
                  days <= 3
                    ? "var(--accent-red)"
                    : days <= 14
                    ? "var(--accent-amber)"
                    : "var(--text-primary)",
              }}
            >
              {days}d
            </span>
          </span>
        </div>

        {/* Bet buttons */}
        {onBet && (
          <>
            {!showBetPanel ? (
              <div className="flex gap-2">
                <button
                  onClick={() => setShowBetPanel(true)}
                  className="flex-1 py-2 rounded-xl text-xs font-semibold transition-all duration-150 hover:opacity-90"
                  style={{
                    background: "rgba(52,211,153,0.12)",
                    color: "var(--accent-green)",
                    border: "1px solid rgba(52,211,153,0.2)",
                  }}
                >
                  BUY YES
                </button>
                <button
                  onClick={() => setShowBetPanel(true)}
                  className="flex-1 py-2 rounded-xl text-xs font-semibold transition-all duration-150 hover:opacity-90"
                  style={{
                    background: "rgba(248,113,113,0.12)",
                    color: "var(--accent-red)",
                    border: "1px solid rgba(248,113,113,0.2)",
                  }}
                >
                  BUY NO
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
                    Amount $
                  </span>
                  <input
                    type="number"
                    min={1}
                    value={betAmount}
                    onChange={(e) => setBetAmount(Number(e.target.value))}
                    className="flex-1 rounded-lg px-2 py-1.5 text-xs focus:outline-none"
                    style={{
                      background: "var(--bg-input)",
                      border: "1px solid var(--border-color)",
                      color: "var(--text-primary)",
                    }}
                    onFocus={(e) => ((e.currentTarget as HTMLElement).style.borderColor = "var(--border-glow)")}
                    onBlur={(e) => ((e.currentTarget as HTMLElement).style.borderColor = "var(--border-color)")}
                  />
                  <button
                    onClick={() => setShowBetPanel(false)}
                    className="text-xs"
                    style={{ color: "var(--text-muted)" }}
                  >
                    ✕
                  </button>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => { onBet(id, "yes", betAmount); setShowBetPanel(false); }}
                    className="flex-1 py-2 rounded-xl text-xs font-semibold"
                    style={{
                      background: "rgba(52,211,153,0.12)",
                      color: "var(--accent-green)",
                      border: "1px solid rgba(52,211,153,0.2)",
                    }}
                  >
                    YES ${betAmount}
                  </button>
                  <button
                    onClick={() => { onBet(id, "no", betAmount); setShowBetPanel(false); }}
                    className="flex-1 py-2 rounded-xl text-xs font-semibold"
                    style={{
                      background: "rgba(248,113,113,0.12)",
                      color: "var(--accent-red)",
                      border: "1px solid rgba(248,113,113,0.2)",
                    }}
                  >
                    NO ${betAmount}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
