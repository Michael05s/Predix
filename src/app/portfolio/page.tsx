import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db/client";

function formatCurrency(v: number): string {
  return v.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
}

const PLATFORM_COLORS: Record<string, string> = {
  polymarket: "#5ae0d3",
  kalshi: "#6c8eff",
  manifold: "#ff9f4a",
};

// Compute live P&L from current market price
function computeLive(pos: {
  side: string;
  shares: number;
  avgPrice: number;
  market: { yesPrice: number; noPrice: number };
}) {
  const currentPrice = pos.side === "yes" ? pos.market.yesPrice : pos.market.noPrice;
  const cost = pos.shares * pos.avgPrice;
  const currentValue = pos.shares * currentPrice;
  const pnl = currentValue - cost;
  const pnlPct = cost > 0 ? (pnl / cost) * 100 : 0;
  return { currentPrice, currentValue, pnl, pnlPct };
}

export default async function PortfolioPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
    select: { id: true, balance: true, totalPnl: true },
  });
  if (!user) redirect("/login");

  const positions = await prisma.position.findMany({
    where: { userId: user.id },
    include: {
      market: {
        select: {
          title: true,
          platform: true,
          category: true,
          yesPrice: true,
          noPrice: true,
          externalId: true,
          lastUpdated: true,
          sourceUrl: true,
        },
      },
    },
    orderBy: { openedAt: "desc" },
  });

  // Fetch live prices from Manifold for open positions
  const openManifoldPositions = positions.filter(
    (p) => p.status === "open" && p.market.platform === "manifold"
  );

  const livePriceMap = new Map<string, number>(); // externalId → current yesPrice

  if (openManifoldPositions.length > 0) {
    await Promise.allSettled(
      openManifoldPositions.map(async (p) => {
        const res = await fetch(
          `https://api.manifold.markets/v0/market/${p.market.externalId}`,
          {
            headers: { Authorization: `Key ${process.env.MANIFOLD_API_KEY}` },
            next: { revalidate: 60 },
          }
        );
        if (!res.ok) return;
        const data = await res.json();
        if (typeof data.probability === "number") {
          livePriceMap.set(p.market.externalId, data.probability);
          // Update DB so other pages benefit too
          await prisma.market.updateMany({
            where: { platform: "manifold", externalId: p.market.externalId },
            data: {
              yesPrice: data.probability,
              noPrice: 1 - data.probability,
              lastUpdated: new Date(),
            },
          });
        }
      })
    );
  }

  // Enrich positions with live P&L using freshest price available
  const enriched = positions.map((p) => {
    if (p.status !== "open") return { ...p, live: null };
    const liveYesPrice = livePriceMap.get(p.market.externalId) ?? p.market.yesPrice;
    const liveNoPrice = 1 - liveYesPrice;
    return {
      ...p,
      live: computeLive({ ...p, market: { ...p.market, yesPrice: liveYesPrice, noPrice: liveNoPrice } }),
      liveYesPrice,
    };
  });

  const openPositions = enriched.filter((p) => p.status === "open");
  const closedPositions = enriched.filter((p) => p.status !== "open");

  const totalOpenValue = openPositions.reduce((sum, p) => sum + (p.live?.currentValue ?? 0), 0);
  const unrealizedPnl = openPositions.reduce((sum, p) => sum + (p.live?.pnl ?? 0), 0);
  const realizedPnl = closedPositions.reduce((sum, p) => sum + p.pnl, 0);

  const pricesAsOf = livePriceMap.size > 0 ? new Date() : (
    openPositions.reduce<Date | null>((oldest, p) => {
      const d = p.market.lastUpdated;
      return !oldest || d < oldest ? d : oldest;
    }, null)
  );

  return (
    <div className="p-8 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-start justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-[#e8ecf4] mb-1">Portfolio</h1>
          <p className="text-[#8892a4] text-sm">Your prediction market positions</p>
        </div>
        {openPositions.length > 0 && (
          <p className="text-xs mt-1">
            <span className="text-[#4fffb0]">● Live</span>
            <span className="text-[#4a5568]"> prices from Manifold</span>
            {pricesAsOf && (
              <span className="text-[#4a5568]">
                {" · "}
                {(() => {
                  const sec = Math.floor((Date.now() - pricesAsOf.getTime()) / 1000);
                  if (sec < 5) return "just now";
                  if (sec < 60) return `${sec}s ago`;
                  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
                  return `${Math.floor(sec / 3600)}h ago`;
                })()}
              </span>
            )}
          </p>
        )}
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <SummaryCard label="Cash Balance" value={formatCurrency(user.balance)} accent />
        <SummaryCard label="Open Value" value={formatCurrency(totalOpenValue)} />
        <SummaryCard
          label="Unrealized P&L"
          value={formatCurrency(unrealizedPnl)}
          positive={unrealizedPnl >= 0}
        />
        <SummaryCard
          label="Realized P&L"
          value={formatCurrency(realizedPnl)}
          positive={realizedPnl >= 0}
        />
      </div>

      {/* Open Positions */}
      <div className="bg-[#0e1117] border border-[#1e2535] rounded-2xl overflow-hidden mb-6">
        <div className="px-6 py-4 border-b border-[#1e2535] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#e8ecf4]">Open Positions</h2>
          <span className="text-xs text-[#8892a4] bg-[#141920] px-2 py-1 rounded-lg">
            {openPositions.length}
          </span>
        </div>
        {openPositions.length === 0 ? (
          <div className="px-6 py-12 text-center text-[#4a5568] text-sm">
            No open positions yet.{" "}
            <a href="/markets" className="text-[#4fffb0] hover:underline">
              Browse markets
            </a>{" "}
            to start trading.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#1e2535]">
                  <th className="text-left px-6 py-3 text-xs font-medium text-[#4a5568] uppercase tracking-wider">Market</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-[#4a5568] uppercase tracking-wider">Side</th>
                  <th className="text-right px-4 py-3 text-xs font-medium text-[#4a5568] uppercase tracking-wider">Shares</th>
                  <th className="text-right px-4 py-3 text-xs font-medium text-[#4a5568] uppercase tracking-wider">Avg Price</th>
                  <th className="text-right px-4 py-3 text-xs font-medium text-[#4a5568] uppercase tracking-wider">Cur. Price</th>
                  <th className="text-right px-4 py-3 text-xs font-medium text-[#4a5568] uppercase tracking-wider">Value</th>
                  <th className="text-right px-6 py-3 text-xs font-medium text-[#4a5568] uppercase tracking-wider">P&L</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#151c28]">
                {openPositions.map((pos) => (
                  <PositionRow key={pos.id} pos={pos} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Closed Positions */}
      {closedPositions.length > 0 && (
        <div className="bg-[#0e1117] border border-[#1e2535] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#1e2535] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#e8ecf4]">Closed Positions</h2>
            <span className="text-xs text-[#8892a4] bg-[#141920] px-2 py-1 rounded-lg">
              {closedPositions.length}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#1e2535]">
                  <th className="text-left px-6 py-3 text-xs font-medium text-[#4a5568] uppercase tracking-wider">Market</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-[#4a5568] uppercase tracking-wider">Side</th>
                  <th className="text-right px-4 py-3 text-xs font-medium text-[#4a5568] uppercase tracking-wider">Shares</th>
                  <th className="text-right px-4 py-3 text-xs font-medium text-[#4a5568] uppercase tracking-wider">Avg Price</th>
                  <th className="text-right px-4 py-3 text-xs font-medium text-[#4a5568] uppercase tracking-wider">Closed</th>
                  <th className="text-right px-6 py-3 text-xs font-medium text-[#4a5568] uppercase tracking-wider">P&L</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#151c28]">
                {closedPositions.map((pos) => (
                  <PositionRow key={pos.id} pos={pos} closed />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function PositionRow({ pos, closed }: { pos: any; closed?: boolean }) {
  const isBull = pos.side === "yes";
  const platColor = PLATFORM_COLORS[pos.market.platform] || "#8892a4";

  // Use live computed values for open positions, stored for closed
  const currentPrice = closed ? pos.currentPrice : (pos.live?.currentPrice ?? pos.currentPrice);
  const currentValue = closed ? pos.currentValue : (pos.live?.currentValue ?? pos.currentValue);
  const pnl = closed ? pos.pnl : (pos.live?.pnl ?? pos.pnl);
  const pnlPct = closed ? pos.pnlPct : (pos.live?.pnlPct ?? pos.pnlPct);

  const pnlColor = pnl >= 0 ? "#4fffb0" : "#ff6b6b";

  return (
    <tr className="hover:bg-[#141920] transition-colors">
      <td className="px-6 py-4">
        <div className="flex items-center gap-2">
          <span
            className="text-xs font-semibold px-1.5 py-0.5 rounded shrink-0"
            style={{ color: platColor, background: `${platColor}18` }}
          >
            {pos.market.platform.slice(0, 3).toUpperCase()}
          </span>
          {pos.market.sourceUrl ? (
            <a
              href={pos.market.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm text-[#e8ecf4] hover:text-[#4fffb0] line-clamp-1 max-w-xs transition-colors"
            >
              {pos.market.title}
            </a>
          ) : (
            <span className="text-sm text-[#e8ecf4] line-clamp-1 max-w-xs">{pos.market.title}</span>
          )}
        </div>
      </td>
      <td className="px-4 py-4">
        <span
          className="text-xs font-bold px-2 py-0.5 rounded-full"
          style={{
            color: isBull ? "#4fffb0" : "#ff6b6b",
            background: isBull ? "rgba(79,255,176,0.12)" : "rgba(255,107,107,0.12)",
          }}
        >
          {isBull ? "YES" : "NO"}
        </span>
      </td>
      <td className="px-4 py-4 text-right text-[#e8ecf4]">{pos.shares.toFixed(2)}</td>
      <td className="px-4 py-4 text-right text-[#e8ecf4]">{(pos.avgPrice * 100).toFixed(1)}¢</td>
      {!closed ? (
        <>
          <td className="px-4 py-4 text-right">
            <span className="text-[#e8ecf4]">{(currentPrice * 100).toFixed(1)}¢</span>
            {/* Price move indicator */}
            {currentPrice !== pos.avgPrice && (
              <span
                className="ml-1 text-xs"
                style={{ color: currentPrice > pos.avgPrice ? "#4fffb0" : "#ff6b6b" }}
              >
                {currentPrice > pos.avgPrice ? "▲" : "▼"}
              </span>
            )}
          </td>
          <td className="px-4 py-4 text-right font-medium text-[#e8ecf4]">
            ${currentValue.toFixed(2)}
          </td>
        </>
      ) : (
        <td className="px-4 py-4 text-right text-[#8892a4] text-xs">
          {pos.closedAt
            ? new Date(pos.closedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })
            : "—"}
        </td>
      )}
      <td className="px-6 py-4 text-right">
        <div>
          <span className="font-semibold text-sm" style={{ color: pnlColor }}>
            {pnl >= 0 ? "+" : ""}${Math.abs(pnl).toFixed(2)}
          </span>
          <span className="text-xs ml-1" style={{ color: pnlColor }}>
            ({pnlPct >= 0 ? "+" : ""}{pnlPct.toFixed(1)}%)
          </span>
        </div>
      </td>
    </tr>
  );
}

function SummaryCard({
  label,
  value,
  accent,
  positive,
}: {
  label: string;
  value: string;
  accent?: boolean;
  positive?: boolean;
}) {
  return (
    <div className="bg-[#0e1117] border border-[#1e2535] rounded-2xl p-5">
      <p className="text-xs text-[#8892a4] mb-2 font-medium uppercase tracking-wider">{label}</p>
      <p
        className="text-xl font-bold"
        style={{
          color:
            accent ? "#4fffb0" :
            positive === true ? "#4fffb0" :
            positive === false ? "#ff6b6b" :
            "#e8ecf4",
        }}
      >
        {value}
      </p>
    </div>
  );
}
