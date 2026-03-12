import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db/client";

function formatCurrency(v: number): string {
  return v.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
}

function formatDate(d: Date | string): string {
  return new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

const PLATFORM_COLORS: Record<string, string> = {
  polymarket: "#5ae0d3",
  kalshi: "#6c8eff",
  manifold: "#ff9f4a",
};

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
      market: { select: { title: true, platform: true, category: true, yesPrice: true } },
    },
    orderBy: { openedAt: "desc" },
  });

  const openPositions = positions.filter((p) => p.status === "open");
  const closedPositions = positions.filter((p) => p.status === "closed");
  const totalOpenValue = openPositions.reduce((sum, p) => sum + p.currentValue, 0);
  const totalCost = openPositions.reduce((sum, p) => sum + p.shares * p.avgPrice, 0);
  const realizedPnl = closedPositions.reduce((sum, p) => sum + p.pnl, 0);
  const unrealizedPnl = openPositions.reduce((sum, p) => sum + p.pnl, 0);

  return (
    <div className="p-8 max-w-6xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-[#e8ecf4] mb-1">Portfolio</h1>
        <p className="text-[#8892a4] text-sm">Your prediction market positions</p>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <SummaryCard label="Open Positions" value={String(openPositions.length)} />
        <SummaryCard
          label="Total Open Value"
          value={formatCurrency(totalOpenValue)}
          accent
        />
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
                  <PositionRow key={pos.id} position={pos} />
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
                  <PositionRow key={pos.id} position={pos} closed />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function PositionRow({ position: pos, closed }: { position: any; closed?: boolean }) {
  const isBull = pos.side === "yes" || pos.side === "YES";
  const pnlColor = pos.pnl >= 0 ? "#4fffb0" : "#ff6b6b";
  const platColor = PLATFORM_COLORS[pos.market.platform] || "#8892a4";

  return (
    <tr className="hover:bg-[#141920] transition-colors">
      <td className="px-6 py-4">
        <div className="flex items-center gap-2">
          <span
            className="text-xs font-semibold px-1.5 py-0.5 rounded"
            style={{ color: platColor, background: `${platColor}18` }}
          >
            {pos.market.platform.slice(0, 3).toUpperCase()}
          </span>
          <span className="text-sm text-[#e8ecf4] line-clamp-1 max-w-xs">{pos.market.title}</span>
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
          <td className="px-4 py-4 text-right text-[#e8ecf4]">{(pos.currentPrice * 100).toFixed(1)}¢</td>
          <td className="px-4 py-4 text-right font-medium text-[#e8ecf4]">
            ${pos.currentValue.toFixed(2)}
          </td>
        </>
      ) : (
        <td className="px-4 py-4 text-right text-[#8892a4] text-xs">
          {pos.closedAt ? new Date(pos.closedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "—"}
        </td>
      )}
      <td className="px-6 py-4 text-right">
        <div>
          <span className="font-semibold text-sm" style={{ color: pnlColor }}>
            {pos.pnl >= 0 ? "+" : ""}${Math.abs(pos.pnl).toFixed(2)}
          </span>
          <span className="text-xs ml-1" style={{ color: pnlColor }}>
            ({pos.pnlPct >= 0 ? "+" : ""}
            {pos.pnlPct.toFixed(1)}%)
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
          color: accent ? "#4fffb0" : positive === true ? "#4fffb0" : positive === false ? "#ff6b6b" : "#e8ecf4",
        }}
      >
        {value}
      </p>
    </div>
  );
}
