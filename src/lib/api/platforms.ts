// src/lib/api/platforms.ts
// Unified interface for all three prediction market platforms

import type { MarketData } from "../agent/analyzer";

// ─────────────────────────────────────────────
// SHARED TYPES
// ─────────────────────────────────────────────

export interface FetchMarketsOptions {
  limit?: number;
  minVolume?: number;
  minDaysLeft?: number;
  maxDaysLeft?: number;
  category?: string;
}

// ─────────────────────────────────────────────
// MANIFOLD MARKETS (play money — great for dev)
// ─────────────────────────────────────────────

export async function fetchManifoldMarkets(
  opts: FetchMarketsOptions = {}
): Promise<MarketData[]> {
  const {
    limit = 50,
    minVolume = 100,
    minDaysLeft = 1,
    maxDaysLeft = 90,
  } = opts;

  const params = new URLSearchParams({
    limit: String(Math.min(limit * 3, 1000)), // fetch more since we filter down
    sort: "last-bet-time",
  });

  const res = await fetch(
    `https://api.manifold.markets/v0/markets?${params}`,
    {
      headers: {
        Authorization: `Key ${process.env.MANIFOLD_API_KEY}`,
      },
      next: { revalidate: 300 }, // cache 5 min in Next.js
    }
  );

  if (!res.ok) throw new Error(`Manifold API error: ${res.status}`);

  const data = await res.json();
  const now = Date.now();

  return data
    .filter((m: any) => {
      if (m.outcomeType !== "BINARY") return false;
      if (m.isResolved) return false;
      if (!m.closeTime) return false;
      const daysLeft = (m.closeTime - now) / (1000 * 60 * 60 * 24);
      if (daysLeft < minDaysLeft || daysLeft > maxDaysLeft) return false;
      if ((m.volume || 0) < minVolume) return false;
      return true;
    })
    .slice(0, limit)
    .map((m: any) => ({
      id: `manifold_${m.id}`,
      platform: "manifold" as const,
      externalId: m.id,
      title: m.question,
      description: typeof m.description === "string" ? m.description : m.question,
      category: m.groupSlugs?.[0] || "general",
      yesPrice: (m.probability || 0.5),
      volume: m.volume || 0,
      liquidity: m.totalLiquidity || 0,
      closeDate: new Date(m.closeTime),
      sourceUrl: m.url,
    }));
}

export async function placeBetManifold(
  marketId: string, // external manifold ID (without prefix)
  side: "YES" | "NO",
  amount: number // in mana
): Promise<{ betId: string; shares: number; fills: any[] }> {
  const res = await fetch("https://api.manifold.markets/v0/bet", {
    method: "POST",
    headers: {
      Authorization: `Key ${process.env.MANIFOLD_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      contractId: marketId,
      outcome: side,
      amount,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Manifold bet failed: ${err}`);
  }

  return res.json();
}

// ─────────────────────────────────────────────
// KALSHI (regulated, USD, US only)
// ─────────────────────────────────────────────

let kalshiToken: string | null = null;
let kalshiTokenExpiry = 0;

async function getKalshiToken(): Promise<string> {
  if (kalshiToken && Date.now() < kalshiTokenExpiry) return kalshiToken;

  const baseUrl = process.env.KALSHI_SANDBOX === "true"
    ? "https://demo-api.kalshi.co"
    : "https://trading-api.kalshi.com";

  const res = await fetch(`${baseUrl}/trade-api/v2/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: process.env.KALSHI_EMAIL,
      password: process.env.KALSHI_PASSWORD,
    }),
  });

  if (!res.ok) throw new Error(`Kalshi login failed: ${res.status}`);

  const data = await res.json();
  kalshiToken = data.token;
  kalshiTokenExpiry = Date.now() + 25 * 60 * 1000; // 25 min (expires at 30)
  return kalshiToken!;
}

export async function fetchKalshiMarkets(
  opts: FetchMarketsOptions = {}
): Promise<MarketData[]> {
  const { limit = 50, minVolume = 1000, maxDaysLeft = 90 } = opts;

  const baseUrl = process.env.KALSHI_SANDBOX === "true"
    ? "https://demo-api.kalshi.co"
    : "https://trading-api.kalshi.com";

  const token = await getKalshiToken();
  const now = Date.now();

  const res = await fetch(
    `${baseUrl}/trade-api/v2/markets?status=open&limit=200`,
    {
      headers: { Authorization: `Bearer ${token}` },
      next: { revalidate: 300 },
    }
  );

  if (!res.ok) throw new Error(`Kalshi markets error: ${res.status}`);

  const data = await res.json();
  const markets = data.markets || [];

  return markets
    .filter((m: any) => {
      const closeDate = new Date(m.close_time);
      const daysLeft = (closeDate.getTime() - now) / (1000 * 60 * 60 * 24);
      if (daysLeft < 1 || daysLeft > maxDaysLeft) return false;
      if ((m.volume || 0) < minVolume) return false;
      return true;
    })
    .slice(0, limit)
    .map((m: any) => ({
      id: `kalshi_${m.ticker}`,
      platform: "kalshi" as const,
      externalId: m.ticker,
      title: m.title,
      description: m.rules_primary || m.title,
      category: m.category || "general",
      yesPrice: m.yes_ask / 100, // Kalshi uses cents (0-100)
      volume: m.volume_24h || 0,
      liquidity: m.open_interest || 0,
      closeDate: new Date(m.close_time),
      sourceUrl: `https://kalshi.com/markets/${m.ticker}`,
    }));
}

export async function placeBetKalshi(
  ticker: string,
  side: "yes" | "no",
  pricePerContract: number, // 0-100 (cents)
  count: number // number of contracts
): Promise<{ orderId: string }> {
  const baseUrl = process.env.KALSHI_SANDBOX === "true"
    ? "https://demo-api.kalshi.co"
    : "https://trading-api.kalshi.com";

  const token = await getKalshiToken();

  const res = await fetch(`${baseUrl}/trade-api/v2/portfolio/orders`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      ticker,
      client_order_id: `predix_${Date.now()}`,
      type: "limit",
      action: "buy",
      side: side,
      count,
      yes_price: side === "yes" ? pricePerContract : undefined,
      no_price: side === "no" ? pricePerContract : undefined,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Kalshi order failed: ${err}`);
  }

  const data = await res.json();
  return { orderId: data.order.order_id };
}

// ─────────────────────────────────────────────
// POLYMARKET (crypto, CLOB, Polygon/USDC)
// ─────────────────────────────────────────────

export async function fetchPolymarketMarkets(
  opts: FetchMarketsOptions = {}
): Promise<MarketData[]> {
  const { limit = 50, minVolume = 10000, maxDaysLeft = 60 } = opts;

  const now = Date.now();

  // Gamma API for market metadata
  const res = await fetch(
    "https://gamma-api.polymarket.com/markets?closed=false&active=true&limit=200",
    { next: { revalidate: 300 } }
  );

  if (!res.ok) throw new Error(`Polymarket markets error: ${res.status}`);

  const data = await res.json();

  return data
    .filter((m: any) => {
      if (!m.endDate) return false;
      const daysLeft =
        (new Date(m.endDate).getTime() - now) / (1000 * 60 * 60 * 24);
      if (daysLeft < 1 || daysLeft > maxDaysLeft) return false;
      if ((m.volume || 0) < minVolume) return false;
      return true;
    })
    .slice(0, limit)
    .map((m: any) => ({
      id: `polymarket_${m.conditionId}`,
      platform: "polymarket" as const,
      externalId: m.conditionId,
      title: m.question,
      description: m.description || m.question,
      category: m.tags?.[0] || "general",
      yesPrice: parseFloat(m.outcomePrices?.[0] || "0.5"),
      volume: parseFloat(m.volume || "0"),
      liquidity: parseFloat(m.liquidity || "0"),
      closeDate: new Date(m.endDate),
      sourceUrl: `https://polymarket.com/event/${m.slug}`,
    }));
}

// Polymarket trading requires wallet signing — this is the setup needed
// Full implementation requires: ethers.js + wallet + CLOB client
export async function placeBetPolymarket(
  conditionId: string,
  side: "yes" | "no",
  price: number, // 0-1
  size: number // USDC amount
): Promise<{ orderId: string }> {
  // TODO: Implement with @polymarket/clob-client + ethers wallet
  // This requires:
  // 1. const wallet = new ethers.Wallet(process.env.POLYMARKET_PRIVATE_KEY)
  // 2. const client = new ClobClient(CLOB_URL, CHAIN_ID, wallet, creds)
  // 3. const order = await client.createAndPostOrder({ tokenID, price, size, side })
  throw new Error(
    "Polymarket trading not yet implemented — requires ethers.js wallet setup"
  );
}

// ─────────────────────────────────────────────
// UNIFIED FETCHER
// ─────────────────────────────────────────────

export async function fetchAllMarkets(
  opts: FetchMarketsOptions & {
    platforms?: ("polymarket" | "kalshi" | "manifold")[];
  } = {}
): Promise<MarketData[]> {
  const platforms = opts.platforms || ["polymarket", "kalshi", "manifold"];

  const results = await Promise.allSettled([
    platforms.includes("polymarket")
      ? fetchPolymarketMarkets(opts)
      : Promise.resolve([]),
    platforms.includes("kalshi")
      ? fetchKalshiMarkets(opts)
      : Promise.resolve([]),
    platforms.includes("manifold")
      ? fetchManifoldMarkets(opts)
      : Promise.resolve([]),
  ]);

  const markets: MarketData[] = [];

  results.forEach((result, i) => {
    if (result.status === "fulfilled") {
      markets.push(...result.value);
    } else {
      const platformName = ["polymarket", "kalshi", "manifold"][i];
      console.error(`Failed to fetch ${platformName} markets:`, result.reason);
    }
  });

  // Sort by volume descending
  return markets.sort((a, b) => b.volume - a.volume);
}
