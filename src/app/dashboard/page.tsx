import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db/client";
import { ConfidenceBadge, RecommendationBadge } from "@/components/AgentBadge";

function formatCurrency(v: number): string {
  return v.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
}

function formatPct(v: number): string {
  return (v >= 0 ? "+" : "") + (v * 100).toFixed(1) + "%";
}

function timeAgo(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const sec = Math.floor((Date.now() - d.getTime()) / 1000);
  if (sec < 60) return `${sec}s ago`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
  return `${Math.floor(sec / 86400)}d ago`;
}

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) redirect("/login");

  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
    select: { id: true, balance: true, totalPnl: true, totalBets: true, winRate: true },
  });

  if (!user) redirect("/login");

  const [lastRun, recentAnalyses, openPositions] = await Promise.all([
    prisma.agentRun.findFirst({ orderBy: { createdAt: "desc" } }),
    prisma.agentAnalysis.findMany({
      take: 8,
      orderBy: { createdAt: "desc" },
      include: {
        market: { select: { title: true, platform: true, category: true } },
      },
    }),
    prisma.position.findMany({
      where: { userId: user.id, status: "open" },
      select: { shares: true, avgPrice: true, side: true, market: { select: { yesPrice: true, noPrice: true } } },
    }),
  ]);

  // Compute live P&L from current market prices
  const totalOpenValue = openPositions.reduce((sum, p) => {
    const price = p.side === "yes" ? p.market.yesPrice : p.market.noPrice;
    return sum + p.shares * price;
  }, 0);
  const totalUnrealizedPnl = openPositions.reduce((sum, p) => {
    const price = p.side === "yes" ? p.market.yesPrice : p.market.noPrice;
    return sum + (p.shares * price - p.shares * p.avgPrice);
  }, 0);

  return (
    <div className="p-8 max-w-6xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-[#e8ecf4] mb-1">Dashboard</h1>
        <p className="text-[#8892a4] text-sm">
          Welcome back, {session.user.name || session.user.email}
        </p>
      </div>

      {/* Stats cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatCard
          label="Cash Balance"
          value={formatCurrency(user.balance)}
          sub="Available to trade"
          accent
        />
        <StatCard
          label="Total P&L"
          value={formatCurrency(user.totalPnl)}
          sub={`${user.totalBets} total bets`}
          positive={user.totalPnl >= 0}
        />
        <StatCard
          label="Win Rate"
          value={`${(user.winRate * 100).toFixed(1)}%`}
          sub="Resolved positions"
        />
        <StatCard
          label="Open Positions"
          value={formatCurrency(totalOpenValue)}
          sub={`${openPositions.length} positions · ${totalUnrealizedPnl >= 0 ? "+" : ""}${formatCurrency(totalUnrealizedPnl)} unrealized`}
          positive={totalUnrealizedPnl >= 0}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent AI Decisions */}
        <div className="lg:col-span-2 bg-[#0e1117] border border-[#1e2535] rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#1e2535] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#e8ecf4]">Recent AI Decisions</h2>
            <a href="/agent" className="text-xs text-[#4fffb0] hover:underline">View all →</a>
          </div>
          {recentAnalyses.length === 0 ? (
            <div className="px-5 py-10 text-center text-[#4a5568] text-sm">
              No agent analyses yet. Run the agent to get started.
            </div>
          ) : (
            <div className="divide-y divide-[#1e2535]">
              {recentAnalyses.map((a) => (
                <div key={a.id} className="px-5 py-3 hover:bg-[#141920] transition-colors">
                  <div className="flex items-start justify-between gap-3 mb-1">
                    <p className="text-sm text-[#e8ecf4] line-clamp-1 flex-1">{a.market.title}</p>
                    <RecommendationBadge recommendation={a.recommendation as any} />
                  </div>
                  <div className="flex items-center gap-3 flex-wrap">
                    <ConfidenceBadge confidence={a.confidence as any} />
                    <span className="text-xs text-[#8892a4]">
                      Edge:{" "}
                      <span className={a.edge >= 0 ? "text-[#4fffb0]" : "text-[#ff6b6b]"}>
                        {a.edge >= 0 ? "+" : ""}
                        {(a.edge * 100).toFixed(1)}%
                      </span>
                    </span>
                    <span className="text-xs text-[#4a5568]">{timeAgo(a.createdAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Last Agent Run */}
        <div className="bg-[#0e1117] border border-[#1e2535] rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#1e2535]">
            <h2 className="text-sm font-semibold text-[#e8ecf4]">Last Agent Run</h2>
          </div>
          {!lastRun ? (
            <div className="px-5 py-10 text-center text-[#4a5568] text-sm">
              No runs yet.
            </div>
          ) : (
            <div className="px-5 py-4 space-y-4">
              <RunStat label="Markets Scanned" value={String(lastRun.marketsScanned)} />
              <RunStat label="Analyses Run" value={String(lastRun.analysesRun)} />
              <RunStat label="Bets Placed" value={String(lastRun.betsPlaced)} />
              <RunStat
                label="Duration"
                value={`${(lastRun.durationMs / 1000).toFixed(1)}s`}
              />
              <RunStat label="Run Time" value={timeAgo(lastRun.createdAt)} />
              {lastRun.errors && (
                <div className="mt-2 p-3 bg-[rgba(255,107,107,0.08)] border border-[rgba(255,107,107,0.2)] rounded-xl">
                  <p className="text-xs text-[#ff6b6b] font-medium mb-1">Errors</p>
                  <p className="text-xs text-[#8892a4] line-clamp-3">{lastRun.errors}</p>
                </div>
              )}
              <a
                href="/agent"
                className="block mt-4 w-full text-center text-xs font-semibold py-2.5 rounded-xl bg-[rgba(79,255,176,0.1)] text-[#4fffb0] border border-[rgba(79,255,176,0.2)] hover:bg-[rgba(79,255,176,0.15)] transition-colors"
              >
                Run Agent Now
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  sub,
  accent,
  positive,
}: {
  label: string;
  value: string;
  sub?: string;
  accent?: boolean;
  positive?: boolean;
}) {
  return (
    <div className="bg-[#0e1117] border border-[#1e2535] rounded-2xl p-5">
      <p className="text-xs text-[#8892a4] mb-2 font-medium uppercase tracking-wider">{label}</p>
      <p
        className="text-2xl font-bold mb-1"
        style={{
          color: accent ? "#4fffb0" : positive === true ? "#4fffb0" : positive === false ? "#ff6b6b" : "#e8ecf4",
        }}
      >
        {value}
      </p>
      {sub && <p className="text-xs text-[#4a5568]">{sub}</p>}
    </div>
  );
}

function RunStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between items-center">
      <span className="text-xs text-[#8892a4]">{label}</span>
      <span className="text-sm font-semibold text-[#e8ecf4]">{value}</span>
    </div>
  );
}
