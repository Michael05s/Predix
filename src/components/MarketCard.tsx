"use client";

import { useState } from "react";
import Link from "next/link";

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
  polymarket: "#5ae0d3",
  kalshi: "#6c8eff",
  manifold: "#ff9f4a",
};

const PLATFORM_BG: Record<string, string> = {
  polymarket: "rgba(90,224,211,0.12)",
  kalshi: "rgba(108,142,255,0.12)",
  manifold: "rgba(255,159,74,0.12)",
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
  const platColor = PLATFORM_COLORS[platform] || "#8892a4";
  const platBg = PLATFORM_BG[platform] || "rgba(136,146,164,0.12)";
  const yesPercent = Math.round(yesPrice * 100);
  const noPercent = 100 - yesPercent;

  return (
    <div className="bg-[#0e1117] border border-[#1e2535] rounded-2xl p-5 hover:border-[#2a3448] transition-all duration-150 flex flex-col gap-4">
      {/* Header row */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            <span
              className="text-xs font-semibold px-2 py-0.5 rounded-full capitalize"
              style={{ color: platColor, background: platBg }}
            >
              {platform}
            </span>
            <span className="text-xs text-[#4a5568] px-2 py-0.5 bg-[#141920] rounded-full capitalize">
              {category}
            </span>
          </div>
          {sourceUrl ? (
            <a
              href={sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-medium text-[#e8ecf4] hover:text-[#4fffb0] transition-colors line-clamp-2 leading-snug"
            >
              {title}
            </a>
          ) : (
            <p className="text-sm font-medium text-[#e8ecf4] line-clamp-2 leading-snug">{title}</p>
          )}
        </div>
      </div>

      {/* Probability bar */}
      <div>
        <div className="flex justify-between items-center mb-1.5">
          <span className="text-xs font-semibold" style={{ color: "#4fffb0" }}>
            YES {yesPercent}%
          </span>
          <span className="text-xs font-semibold" style={{ color: "#ff6b6b" }}>
            NO {noPercent}%
          </span>
        </div>
        <div className="h-1.5 bg-[#1e2535] rounded-full overflow-hidden">
          <div
            className="h-full rounded-full"
            style={{
              width: `${yesPercent}%`,
              background: `linear-gradient(90deg, #4fffb0 0%, #3de89d 100%)`,
            }}
          />
        </div>
      </div>

      {/* Stats row */}
      <div className="flex items-center justify-between text-xs text-[#8892a4]">
        <span title="Trading volume">
          <span className="text-[#4a5568]">Vol</span>{" "}
          <span className="text-[#e8ecf4] font-medium">{formatVolume(volume)}</span>
        </span>
        <span>
          <span className="text-[#4a5568]">Closes in</span>{" "}
          <span
            className="font-medium"
            style={{ color: days <= 3 ? "#ff6b6b" : days <= 14 ? "#f59e0b" : "#e8ecf4" }}
          >
            {days}d
          </span>
        </span>
      </div>

      {/* Bet buttons */}
      {onBet && (
        <>
          {!showBetPanel ? (
            <div className="flex gap-2 pt-1">
              <button
                onClick={() => setShowBetPanel(true)}
                className="flex-1 py-2 rounded-xl text-xs font-semibold transition-all duration-150 hover:opacity-90"
                style={{ background: "rgba(79,255,176,0.15)", color: "#4fffb0", border: "1px solid rgba(79,255,176,0.25)" }}
              >
                BUY YES
              </button>
              <button
                onClick={() => setShowBetPanel(true)}
                className="flex-1 py-2 rounded-xl text-xs font-semibold transition-all duration-150 hover:opacity-90"
                style={{ background: "rgba(255,107,107,0.15)", color: "#ff6b6b", border: "1px solid rgba(255,107,107,0.25)" }}
              >
                BUY NO
              </button>
            </div>
          ) : (
            <div className="pt-1 space-y-2">
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#8892a4]">Amount $</span>
                <input
                  type="number"
                  min={1}
                  value={betAmount}
                  onChange={(e) => setBetAmount(Number(e.target.value))}
                  className="flex-1 bg-[#141920] border border-[#1e2535] rounded-lg px-2 py-1.5 text-xs text-[#e8ecf4] focus:outline-none focus:border-[#4fffb0]"
                />
                <button
                  onClick={() => setShowBetPanel(false)}
                  className="text-xs text-[#4a5568] hover:text-[#8892a4]"
                >
                  ✕
                </button>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => { onBet(id, "yes", betAmount); setShowBetPanel(false); }}
                  className="flex-1 py-2 rounded-xl text-xs font-semibold"
                  style={{ background: "rgba(79,255,176,0.15)", color: "#4fffb0", border: "1px solid rgba(79,255,176,0.25)" }}
                >
                  YES ${betAmount}
                </button>
                <button
                  onClick={() => { onBet(id, "no", betAmount); setShowBetPanel(false); }}
                  className="flex-1 py-2 rounded-xl text-xs font-semibold"
                  style={{ background: "rgba(255,107,107,0.15)", color: "#ff6b6b", border: "1px solid rgba(255,107,107,0.25)" }}
                >
                  NO ${betAmount}
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
