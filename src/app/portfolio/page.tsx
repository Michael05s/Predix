import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db/client";
import Link from "next/link";

function formatCurrency(v: number): string {
  return v.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
}

const PLATFORM_COLORS: Record<string, string> = {
  polymarket: "#60a5fa",
  kalshi: "#a78bfa",
  manifold: "#fbbf24",
};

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

  // Guest demo state
  if (!session?.user?.email) {
    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto">
        <div className="mb-8">
          <h1 className="text-2xl lg:text-3xl font-bold mb-1" style={{ color: "var(--text-primary)", letterSpacing: "-0.5px" }}>Portfolio</h1>
          <p className="text-sm" style={{ color: "var(--text-secondary)" }}>Your prediction market positions</p>
        </div>

        {/* Blurred placeholder summary cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {["Cash Balance", "Open Value", "Unrealized P&L", "Realized P&L"].map((label) => (
            <div key={label} className="rounded-2xl p-5 relative overflow-hidden" style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)" }}>
              <p className="text-xs font-medium uppercase tracking-wider mb-2" style={{ color: "var(--text-secondary)" }}>{label}</p>
              <div className="h-7 w-20 rounded-lg" style={{ background: "rgba(139,92,246,0.1)" }} />
              <div className="absolute inset-0 flex items-center justify-center rounded-2xl" style={{ background: "rgba(10,10,20,0.5)", backdropFilter: "blur(2px)" }}>
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ color: "var(--text-muted)" }}>
                  <rect x="3" y="7" width="10" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.4" />
                  <path d="M5 7V5a3 3 0 016 0v2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                </svg>
              </div>
            </div>
          ))}
        </div>

        {/* CTA */}
        <div
          className="rounded-2xl p-12 text-center"
          style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)" }}
        >
          <div
            className="w-16 h-16 rounded-2xl flex items-center justify-center text-3xl mx-auto mb-5"
            style={{ background: "var(--gradient-purple)", boxShadow: "0 0 32px rgba(139,92,246,0.4)" }}
          >
            📊
          </div>
          <h2 className="text-xl font-bold mb-2" style={{ color: "var(--text-primary)" }}>
            Track your positions
          </h2>
          <p className="text-sm mb-6 max-w-xs mx-auto leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            Sign in to manage your prediction market portfolio, track P&L, and see live position values.
          </p>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl text-white font-semibold transition-all hover:-translate-y-0.5"
            style={{ background: "var(--gradient-purple)", boxShadow: "0 4px 20px rgba(139,92,246,0.4)" }}
          >
            ⚡ Sign In Free
          </Link>
        </div>
      </div>
    );
  }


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

  const openManifoldPositions = positions.filter(
    (p) => p.status === "open" && p.market.platform === "manifold"
  );

  const livePriceMap = new Map<string, number>();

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
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-start justify-between mb-8">
        <div>
          <h1 className="text-2xl lg:text-3xl font-bold mb-1" style={{ color: "var(--text-primary)", letterSpacing: "-0.5px" }}>
            Portfolio
          </h1>
          <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
            Your prediction market positions
          </p>
        </div>
        {openPositions.length > 0 && (
          <p className="text-xs mt-1 flex items-center gap-1">
            <span style={{ color: "var(--accent-green)" }}>● Live</span>
            <span style={{ color: "var(--text-muted)" }}>prices from Manifold</span>
            {pricesAsOf && (
              <span style={{ color: "var(--text-muted)" }}>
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
      <div
        className="rounded-2xl overflow-hidden mb-6"
        style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)" }}
      >
        <div
          className="px-6 py-4 flex items-center justify-between"
          style={{ borderBottom: "1px solid var(--border-color)" }}
        >
          <h2 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
            Open Positions
          </h2>
          <span
            className="text-xs px-2 py-1 rounded-lg"
            style={{ color: "var(--text-secondary)", background: "rgba(255,255,255,0.04)" }}
          >
            {openPositions.length}
          </span>
        </div>
        {openPositions.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm" style={{ color: "var(--text-muted)" }}>
            No open positions yet.{" "}
            <a href="/markets" style={{ color: "var(--accent-purple-light)" }} className="hover:underline">
              Browse markets
            </a>{" "}
            to start trading.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr style={{ borderBottom: "1px solid var(--border-color)" }}>
                  {["Market", "Side", "Shares", "Avg Price", "Cur. Price", "Value", "P&L"].map((h, i) => (
                    <th
                      key={h}
                      className={`py-3 text-xs font-medium uppercase tracking-wider ${i === 0 ? "text-left px-6" : i === 6 ? "text-right px-6" : i === 1 ? "text-left px-4" : "text-right px-4"}`}
                      style={{ color: "var(--text-muted)" }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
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
        <div
          className="rounded-2xl overflow-hidden"
          style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)" }}
        >
          <div
            className="px-6 py-4 flex items-center justify-between"
            style={{ borderBottom: "1px solid var(--border-color)" }}
          >
            <h2 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
              Closed Positions
            </h2>
            <span
              className="text-xs px-2 py-1 rounded-lg"
              style={{ color: "var(--text-secondary)", background: "rgba(255,255,255,0.04)" }}
            >
              {closedPositions.length}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr style={{ borderBottom: "1px solid var(--border-color)" }}>
                  {["Market", "Side", "Shares", "Avg Price", "Closed", "P&L"].map((h, i) => (
                    <th
                      key={h}
                      className={`py-3 text-xs font-medium uppercase tracking-wider ${i === 0 ? "text-left px-6" : i === 5 ? "text-right px-6" : i === 1 ? "text-left px-4" : "text-right px-4"}`}
                      style={{ color: "var(--text-muted)" }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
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
  const platColor = PLATFORM_COLORS[pos.market.platform] || "#8888a8";

  const currentPrice = closed ? pos.currentPrice : (pos.live?.currentPrice ?? pos.currentPrice);
  const currentValue = closed ? pos.currentValue : (pos.live?.currentValue ?? pos.currentValue);
  const pnl = closed ? pos.pnl : (pos.live?.pnl ?? pos.pnl);
  const pnlPct = closed ? pos.pnlPct : (pos.live?.pnlPct ?? pos.pnlPct);
  const pnlColor = pnl >= 0 ? "var(--accent-green)" : "var(--accent-red)";

  return (
    <tr
      className="predix-row-hover"
    >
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
              className="predix-link-hover text-sm line-clamp-1 max-w-xs"
            >
              {pos.market.title}
            </a>
          ) : (
            <span className="text-sm line-clamp-1 max-w-xs" style={{ color: "var(--text-primary)" }}>
              {pos.market.title}
            </span>
          )}
        </div>
      </td>
      <td className="px-4 py-4">
        <span
          className="text-xs font-bold px-2 py-0.5 rounded-full"
          style={{
            color: isBull ? "var(--accent-green)" : "var(--accent-red)",
            background: isBull ? "rgba(52,211,153,0.12)" : "rgba(248,113,113,0.12)",
          }}
        >
          {isBull ? "YES" : "NO"}
        </span>
      </td>
      <td className="px-4 py-4 text-right" style={{ color: "var(--text-primary)" }}>
        {pos.shares.toFixed(2)}
      </td>
      <td className="px-4 py-4 text-right" style={{ color: "var(--text-primary)" }}>
        {(pos.avgPrice * 100).toFixed(1)}¢
      </td>
      {!closed ? (
        <>
          <td className="px-4 py-4 text-right">
            <span style={{ color: "var(--text-primary)" }}>{(currentPrice * 100).toFixed(1)}¢</span>
            {currentPrice !== pos.avgPrice && (
              <span
                className="ml-1 text-xs"
                style={{ color: currentPrice > pos.avgPrice ? "var(--accent-green)" : "var(--accent-red)" }}
              >
                {currentPrice > pos.avgPrice ? "▲" : "▼"}
              </span>
            )}
          </td>
          <td className="px-4 py-4 text-right font-medium" style={{ color: "var(--text-primary)" }}>
            ${currentValue.toFixed(2)}
          </td>
        </>
      ) : (
        <td className="px-4 py-4 text-right text-xs" style={{ color: "var(--text-muted)" }}>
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
  const valueColor =
    accent
      ? "var(--accent-purple-light)"
      : positive === true
      ? "var(--accent-green)"
      : positive === false
      ? "var(--accent-red)"
      : "var(--text-primary)";

  return (
    <div
      className="predix-card-hover rounded-2xl p-5"
      style={{
        background: "var(--bg-card)",
      }}
    >
      <p className="text-xs font-medium uppercase tracking-wider mb-2" style={{ color: "var(--text-secondary)" }}>
        {label}
      </p>
      <p className="text-xl font-bold" style={{ color: valueColor }}>
        {value}
      </p>
    </div>
  );
}
