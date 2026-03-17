"use client";

import { useState, useEffect, useCallback } from "react";
import { useSession } from "next-auth/react";
import { MarketCard } from "@/components/MarketCard";
import { AuthPromptModal } from "@/components/AuthPromptModal";

type Platform = "all" | "polymarket" | "kalshi" | "manifold";

interface BetState {
  loading: boolean;
  success: string;
  error: string;
}

interface Market {
  id: string;
  platform: "polymarket" | "kalshi" | "manifold";
  title: string;
  description: string;
  category: string;
  yesPrice: number;
  noPrice: number;
  volume: number;
  liquidity: number;
  closeDate: string;
  resolved: boolean;
  sourceUrl?: string;
}

const PLATFORM_TABS: { value: Platform; label: string; color: string }[] = [
  { value: "all", label: "All Markets", color: "#a78bfa" },
  { value: "polymarket", label: "Polymarket", color: "#60a5fa" },
  { value: "kalshi", label: "Kalshi", color: "#a78bfa" },
  { value: "manifold", label: "Manifold", color: "#fbbf24" },
];

export default function MarketsPage() {
  const { data: session } = useSession();
  const [markets, setMarkets] = useState<Market[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState("");
  const [platform, setPlatform] = useState<Platform>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [betState, setBetState] = useState<BetState>({ loading: false, success: "", error: "" });
  const [showAuthModal, setShowAuthModal] = useState(false);
  const PAGE_SIZE = 20;

  const loadMarkets = useCallback(async (refresh = false) => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        limit: String(PAGE_SIZE),
        offset: String((page - 1) * PAGE_SIZE),
      });
      if (platform !== "all") params.set("platform", platform);
      if (search.trim()) params.set("search", search.trim());
      if (refresh) params.set("refresh", "true");

      const res = await fetch(`/api/markets?${params}`);
      if (!res.ok) throw new Error(`Failed to load markets (${res.status})`);
      const data = await res.json();

      if (!refresh && (data.total || 0) === 0) {
        return loadMarkets(true);
      }

      setMarkets(data.markets || []);
      setTotal(data.total || 0);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [platform, search, page]);

  useEffect(() => { setPage(1); }, [platform, search]);
  useEffect(() => { loadMarkets(); }, [loadMarkets]);

  async function handleBet(marketId: string, side: "yes" | "no", amount: number) {
    if (!session) {
      setShowAuthModal(true);
      return;
    }
    setBetState({ loading: true, success: "", error: "" });
    try {
      const res = await fetch("/api/positions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ marketId, side, amount }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Bet failed");
      setBetState({ loading: false, success: `Placed $${amount} ${side.toUpperCase()} bet!`, error: "" });
      setTimeout(() => setBetState((s) => ({ ...s, success: "" })), 3000);
    } catch (e: any) {
      setBetState({ loading: false, success: "", error: e.message });
      setTimeout(() => setBetState((s) => ({ ...s, error: "" })), 4000);
    }
  }

  async function handleFetchFresh() {
    setFetching(true);
    setPage(1);
    await loadMarkets(true);
    setFetching(false);
  }

  const totalPages = Math.ceil(total / PAGE_SIZE);

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto">
      {showAuthModal && (
        <AuthPromptModal
          onClose={() => setShowAuthModal(false)}
          message="Sign in to place bets and track your positions across all prediction markets."
        />
      )}
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-6 lg:mb-8">
        <div>
          <h1 className="text-2xl lg:text-3xl font-bold mb-1" style={{ color: "var(--text-primary)", letterSpacing: "-0.5px" }}>
            Markets
          </h1>
          <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
            {total > 0 ? `${total.toLocaleString()} markets available` : "Browse prediction markets"}
          </p>
        </div>
        <button
          onClick={handleFetchFresh}
          disabled={fetching}
          className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all disabled:opacity-50"
          style={{
            background: "var(--bg-card)",
            border: "1px solid var(--border-color)",
            color: "var(--text-secondary)",
          }}
          onMouseEnter={(e) => {
            (e.currentTarget as HTMLElement).style.borderColor = "var(--border-glow)";
            (e.currentTarget as HTMLElement).style.color = "var(--text-primary)";
          }}
          onMouseLeave={(e) => {
            (e.currentTarget as HTMLElement).style.borderColor = "var(--border-color)";
            (e.currentTarget as HTMLElement).style.color = "var(--text-secondary)";
          }}
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" className={fetching ? "animate-spin" : ""}>
            <path d="M12 7C12 9.76 9.76 12 7 12C4.24 12 2 9.76 2 7C2 4.24 4.24 2 7 2C8.5 2 9.85 2.63 10.8 3.63" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            <path d="M11 1V4H8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {fetching ? "Fetching..." : "Refresh Markets"}
        </button>
      </div>

      {/* Platform tabs */}
      <div
        className="flex items-center gap-1 mb-6 rounded-xl p-1 w-fit"
        style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)" }}
      >
        {PLATFORM_TABS.map((tab) => (
          <button
            key={tab.value}
            onClick={() => setPlatform(tab.value)}
            className="px-4 py-2 rounded-lg text-sm font-medium transition-all duration-150"
            style={
              platform === tab.value
                ? {
                    background:
                      tab.value === "all"
                        ? "var(--gradient-purple)"
                        : `${tab.color}18`,
                    color: tab.value === "all" ? "#fff" : tab.color,
                    boxShadow: tab.value === "all" ? "0 2px 12px rgba(139,92,246,0.3)" : undefined,
                  }
                : { color: "var(--text-secondary)" }
            }
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Search */}
      <div className="relative mb-6">
        <svg
          className="absolute left-3.5 top-1/2 -translate-y-1/2"
          style={{ color: "var(--text-muted)" }}
          width="16" height="16" viewBox="0 0 16 16" fill="none"
        >
          <circle cx="7" cy="7" r="5" stroke="currentColor" strokeWidth="1.5" />
          <path d="M11 11L14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search markets..."
          className="w-full max-w-md rounded-xl pl-10 pr-4 py-2.5 text-sm outline-none transition-all"
          style={{
            background: "var(--bg-input)",
            border: "1px solid var(--border-color)",
            color: "var(--text-primary)",
          }}
          onFocus={(e) => ((e.currentTarget as HTMLElement).style.borderColor = "var(--border-glow)")}
          onBlur={(e) => ((e.currentTarget as HTMLElement).style.borderColor = "var(--border-color)")}
        />
      </div>

      {/* Toasts */}
      {betState.success && (
        <div
          className="mb-4 p-4 rounded-xl text-sm"
          style={{
            background: "rgba(52,211,153,0.08)",
            border: "1px solid rgba(52,211,153,0.2)",
            color: "var(--accent-green)",
          }}
        >
          {betState.success}
        </div>
      )}
      {(betState.error || error) && (
        <div
          className="mb-4 p-4 rounded-xl text-sm"
          style={{
            background: "rgba(248,113,113,0.08)",
            border: "1px solid rgba(248,113,113,0.2)",
            color: "var(--accent-red)",
          }}
        >
          {betState.error || error}
        </div>
      )}

      {/* Markets grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="rounded-2xl p-5 h-52 animate-pulse"
              style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)" }}
            >
              <div className="h-4 rounded mb-3 w-1/2" style={{ background: "var(--bg-input)" }} />
              <div className="h-3 rounded mb-2 w-full" style={{ background: "var(--bg-input)" }} />
              <div className="h-3 rounded mb-4 w-3/4" style={{ background: "var(--bg-input)" }} />
              <div className="h-1.5 rounded mb-4" style={{ background: "var(--bg-input)" }} />
              <div className="h-3 rounded w-1/3" style={{ background: "var(--bg-input)" }} />
            </div>
          ))}
        </div>
      ) : markets.length === 0 ? (
        <div className="text-center py-20" style={{ color: "var(--text-muted)" }}>
          <p className="text-lg mb-2">No markets found</p>
          <p className="text-sm">Try refreshing or changing your filters</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {markets.map((m) => (
              <MarketCard
                key={m.id}
                id={m.id}
                platform={m.platform}
                title={m.title}
                category={m.category}
                yesPrice={m.yesPrice}
                volume={m.volume}
                liquidity={m.liquidity}
                closeDate={m.closeDate}
                sourceUrl={m.sourceUrl}
                onBet={handleBet}
              />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-3 mt-8">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="px-4 py-2 rounded-xl text-sm transition-all disabled:opacity-40"
                style={{
                  background: "var(--bg-card)",
                  border: "1px solid var(--border-color)",
                  color: "var(--text-secondary)",
                }}
              >
                ← Prev
              </button>
              <span className="text-sm" style={{ color: "var(--text-secondary)" }}>
                Page {page} of {totalPages}
              </span>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="px-4 py-2 rounded-xl text-sm transition-all disabled:opacity-40"
                style={{
                  background: "var(--bg-card)",
                  border: "1px solid var(--border-color)",
                  color: "var(--text-secondary)",
                }}
              >
                Next →
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
