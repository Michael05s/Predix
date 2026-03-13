import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db/client";
import { ConfidenceBadge, RecommendationBadge } from "@/components/AgentBadge";

function formatCurrency(v: number): string {
  return v.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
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

  const totalOpenValue = openPositions.reduce((sum, p) => {
    const price = p.side === "yes" ? p.market.yesPrice : p.market.noPrice;
    return sum + p.shares * price;
  }, 0);
  const totalUnrealizedPnl = openPositions.reduce((sum, p) => {
    const price = p.side === "yes" ? p.market.yesPrice : p.market.noPrice;
    return sum + (p.shares * price - p.shares * p.avgPrice);
  }, 0);

  return (
    <div className="relative min-h-full">
      {/* Top glow */}
      <div
        className="absolute top-0 left-0 right-0 pointer-events-none"
        style={{ height: 300, background: "var(--gradient-glow)", zIndex: 0 }}
      />

      <div className="relative z-10 p-8 max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-1" style={{ color: "var(--text-primary)", letterSpacing: "-0.5px" }}>
            Dashboard
          </h1>
          <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
            Welcome back, {session.user.name || session.user.email}
          </p>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <StatCard
            label="Cash Balance"
            value={formatCurrency(user.balance)}
            sub="Available to trade"
            icon="💰"
            accent
            delay={0}
          />
          <StatCard
            label="Total P&L"
            value={formatCurrency(user.totalPnl)}
            sub={`${user.totalBets} total bets`}
            icon="📈"
            positive={user.totalPnl >= 0}
            delay={80}
          />
          <StatCard
            label="Win Rate"
            value={`${(user.winRate * 100).toFixed(1)}%`}
            sub="Resolved positions"
            icon="🎯"
            delay={160}
          />
          <StatCard
            label="Open Positions"
            value={formatCurrency(totalOpenValue)}
            sub={`${openPositions.length} positions · ${totalUnrealizedPnl >= 0 ? "+" : ""}${formatCurrency(totalUnrealizedPnl)} unrealized`}
            icon="📊"
            positive={openPositions.length > 0 ? totalUnrealizedPnl >= 0 : undefined}
            delay={240}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Recent AI Decisions */}
          <div
            className="lg:col-span-2 rounded-2xl overflow-hidden"
            style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border-color)",
              animation: "fadeInUp 0.5s ease 0.2s both",
            }}
          >
            <div
              className="px-6 py-4 flex items-center justify-between"
              style={{ borderBottom: "1px solid var(--border-color)" }}
            >
              <h2 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
                Recent AI Decisions
              </h2>
              <a
                href="/agent"
                className="text-xs font-medium transition-colors"
                style={{ color: "var(--accent-purple-light)" }}
              >
                View all →
              </a>
            </div>
            {recentAnalyses.length === 0 ? (
              <div className="px-6 py-12 text-center text-sm" style={{ color: "var(--text-muted)" }}>
                No agent analyses yet. Run the agent to get started.
              </div>
            ) : (
              <div style={{ borderBottom: "none" }}>
                {recentAnalyses.map((a) => (
                  <div
                    key={a.id}
                    className="px-6 py-3 transition-colors cursor-default"
                    style={{ borderBottom: "1px solid var(--border-color)" }}
                    onMouseEnter={(e) => {
                      (e.currentTarget as HTMLElement).style.background = "rgba(139,92,246,0.04)";
                    }}
                    onMouseLeave={(e) => {
                      (e.currentTarget as HTMLElement).style.background = "";
                    }}
                  >
                    <div className="flex items-start justify-between gap-3 mb-1">
                      <p className="text-sm line-clamp-1 flex-1" style={{ color: "var(--text-primary)" }}>
                        {a.market.title}
                      </p>
                      <RecommendationBadge recommendation={a.recommendation as any} />
                    </div>
                    <div className="flex items-center gap-3 flex-wrap">
                      <ConfidenceBadge confidence={a.confidence as any} />
                      <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
                        Edge:{" "}
                        <span style={{ color: a.edge >= 0 ? "var(--accent-green)" : "var(--accent-red)" }}>
                          {a.edge >= 0 ? "+" : ""}
                          {(a.edge * 100).toFixed(1)}%
                        </span>
                      </span>
                      <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                        {timeAgo(a.createdAt)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Last Agent Run */}
          <div
            className="rounded-2xl overflow-hidden"
            style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border-color)",
              animation: "fadeInUp 0.5s ease 0.3s both",
            }}
          >
            <div
              className="px-6 py-4"
              style={{ borderBottom: "1px solid var(--border-color)" }}
            >
              <h2 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
                Last Agent Run
              </h2>
            </div>
            {!lastRun ? (
              <div className="px-6 py-12 text-center text-sm" style={{ color: "var(--text-muted)" }}>
                No runs yet.
              </div>
            ) : (
              <div className="px-6 py-5 space-y-4">
                <RunStat label="Markets Scanned" value={String(lastRun.marketsScanned)} />
                <RunStat label="Analyses Run" value={String(lastRun.analysesRun)} />
                <RunStat label="Bets Placed" value={String(lastRun.betsPlaced)} />
                <RunStat label="Duration" value={`${(lastRun.durationMs / 1000).toFixed(1)}s`} />
                <RunStat label="Run Time" value={timeAgo(lastRun.createdAt)} />
                {lastRun.errors && (
                  <div
                    className="mt-2 p-3 rounded-xl"
                    style={{
                      background: "rgba(248,113,113,0.08)",
                      border: "1px solid rgba(248,113,113,0.2)",
                    }}
                  >
                    <p className="text-xs font-medium mb-1" style={{ color: "var(--accent-red)" }}>
                      Errors
                    </p>
                    <p className="text-xs line-clamp-3" style={{ color: "var(--text-secondary)" }}>
                      {lastRun.errors}
                    </p>
                  </div>
                )}
                <a
                  href="/agent"
                  className="block mt-4 w-full text-center text-xs font-semibold py-2.5 rounded-xl text-white transition-all duration-200 hover:-translate-y-0.5"
                  style={{
                    background: "var(--gradient-purple)",
                    boxShadow: "0 4px 16px rgba(139,92,246,0.3)",
                  }}
                >
                  Run Agent Now
                </a>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  sub,
  icon,
  accent,
  positive,
  delay = 0,
}: {
  label: string;
  value: string;
  sub?: string;
  icon?: string;
  accent?: boolean;
  positive?: boolean;
  delay?: number;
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
      className="rounded-2xl p-5 relative overflow-hidden transition-all duration-200 cursor-default group"
      style={{
        background: "var(--bg-card)",
        border: "1px solid var(--border-color)",
        animation: `fadeInUp 0.5s ease ${delay}ms both`,
      }}
      onMouseEnter={(e) => {
        const el = e.currentTarget as HTMLElement;
        el.style.borderColor = "rgba(139,92,246,0.2)";
        el.style.transform = "translateY(-2px)";
        el.style.boxShadow = "var(--shadow-glow)";
      }}
      onMouseLeave={(e) => {
        const el = e.currentTarget as HTMLElement;
        el.style.borderColor = "";
        el.style.transform = "";
        el.style.boxShadow = "";
      }}
    >
      {/* Top gradient bar (shows on hover via pseudo) */}
      <div
        className="absolute top-0 left-0 right-0 h-px opacity-0 group-hover:opacity-100 transition-opacity"
        style={{ background: "var(--gradient-purple)" }}
      />
      <div className="flex items-center justify-between mb-3">
        <p className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
          {label}
        </p>
        {icon && (
          <span className="text-base" style={{ color: "var(--accent-purple-light)" }}>
            {icon}
          </span>
        )}
      </div>
      <p className="text-2xl font-bold mb-1" style={{ color: valueColor, letterSpacing: "-0.5px" }}>
        {value}
      </p>
      {sub && (
        <p className="text-xs" style={{ color: "var(--text-muted)" }}>
          {sub}
        </p>
      )}
    </div>
  );
}

function RunStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between items-center">
      <span className="text-xs" style={{ color: "var(--text-secondary)" }}>
        {label}
      </span>
      <span className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
        {value}
      </span>
    </div>
  );
}
