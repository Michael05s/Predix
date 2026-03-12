"use client";

import { useState, useEffect, useCallback } from "react";
import { MarketCard } from "@/components/MarketCard";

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
  { value: "all", label: "All Markets", color: "#e8ecf4" },
  { value: "polymarket", label: "Polymarket", color: "#5ae0d3" },
  { value: "kalshi", label: "Kalshi", color: "#6c8eff" },
  { value: "manifold", label: "Manifold", color: "#ff9f4a" },
];

export default function MarketsPage() {
  const [markets, setMarkets] = useState<Market[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState("");
  const [platform, setPlatform] = useState<Platform>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [betState, setBetState] = useState<BetState>({ loading: false, success: "", error: "" });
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

      // If DB was empty, auto-fetch from platforms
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

  useEffect(() => {
    setPage(1);
  }, [platform, search]);

  useEffect(() => {
    loadMarkets();
  }, [loadMarkets]);

  async function handleBet(marketId: string, side: "yes" | "no", amount: number) {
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
    <div className="p-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-[#e8ecf4] mb-1">Markets</h1>
          <p className="text-[#8892a4] text-sm">
            {total > 0 ? `${total.toLocaleString()} markets available` : "Browse prediction markets"}
          </p>
        </div>
        <button
          onClick={handleFetchFresh}
          disabled={fetching}
          className="flex items-center gap-2 px-4 py-2 bg-[#0e1117] border border-[#1e2535] hover:border-[#2a3448] text-[#8892a4] hover:text-[#e8ecf4] text-sm rounded-xl transition-all disabled:opacity-50"
        >
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" className={fetching ? "animate-spin" : ""}>
            <path d="M12 7C12 9.76 9.76 12 7 12C4.24 12 2 9.76 2 7C2 4.24 4.24 2 7 2C8.5 2 9.85 2.63 10.8 3.63" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            <path d="M11 1V4H8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {fetching ? "Fetching..." : "Refresh Markets"}
        </button>
      </div>

      {/* Platform tabs */}
      <div className="flex items-center gap-1 mb-5 bg-[#0e1117] border border-[#1e2535] rounded-xl p-1 w-fit">
        {PLATFORM_TABS.map((tab) => (
          <button
            key={tab.value}
            onClick={() => setPlatform(tab.value)}
            className="px-4 py-2 rounded-lg text-sm font-medium transition-all duration-150"
            style={
              platform === tab.value
                ? {
                    background: tab.value === "all" ? "#1e2535" : `${tab.color}18`,
                    color: tab.value === "all" ? "#e8ecf4" : tab.color,
                  }
                : { color: "#8892a4" }
            }
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Search */}
      <div className="relative mb-6">
        <svg
          className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#4a5568]"
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
        >
          <circle cx="7" cy="7" r="5" stroke="currentColor" strokeWidth="1.5" />
          <path d="M11 11L14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search markets..."
          className="w-full max-w-md bg-[#0e1117] border border-[#1e2535] focus:border-[#4fffb0] focus:outline-none text-[#e8ecf4] placeholder-[#4a5568] rounded-xl pl-10 pr-4 py-2.5 text-sm transition-colors"
        />
      </div>

      {/* Bet feedback toasts */}
      {betState.success && (
        <div className="mb-4 p-4 bg-[rgba(79,255,176,0.08)] border border-[rgba(79,255,176,0.2)] rounded-xl text-[#4fffb0] text-sm">
          {betState.success}
        </div>
      )}
      {betState.error && (
        <div className="mb-4 p-4 bg-[rgba(255,107,107,0.08)] border border-[rgba(255,107,107,0.2)] rounded-xl text-[#ff6b6b] text-sm">
          {betState.error}
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="mb-4 p-4 bg-[rgba(255,107,107,0.08)] border border-[rgba(255,107,107,0.2)] rounded-xl text-[#ff6b6b] text-sm">
          {error}
        </div>
      )}

      {/* Markets grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="bg-[#0e1117] border border-[#1e2535] rounded-2xl p-5 h-52 animate-pulse">
              <div className="h-4 bg-[#1e2535] rounded mb-3 w-1/2" />
              <div className="h-3 bg-[#1e2535] rounded mb-2 w-full" />
              <div className="h-3 bg-[#1e2535] rounded mb-4 w-3/4" />
              <div className="h-1.5 bg-[#1e2535] rounded mb-4" />
              <div className="h-3 bg-[#1e2535] rounded w-1/3" />
            </div>
          ))}
        </div>
      ) : markets.length === 0 ? (
        <div className="text-center py-20 text-[#4a5568]">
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

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-8">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="px-4 py-2 bg-[#0e1117] border border-[#1e2535] rounded-lg text-sm text-[#8892a4] hover:text-[#e8ecf4] disabled:opacity-40"
              >
                ← Prev
              </button>
              <span className="text-sm text-[#8892a4]">
                Page {page} of {totalPages}
              </span>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="px-4 py-2 bg-[#0e1117] border border-[#1e2535] rounded-lg text-sm text-[#8892a4] hover:text-[#e8ecf4] disabled:opacity-40"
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
