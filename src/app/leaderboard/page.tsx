import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db/client";
import Image from "next/image";

function formatCurrency(v: number): string {
  return v.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

export default async function LeaderboardPage() {
  const session = await getServerSession(authOptions);

  const currentUser = session?.user?.email
    ? await prisma.user.findUnique({ where: { email: session.user.email }, select: { id: true } })
    : null;

  const users = await prisma.user.findMany({
    select: {
      id: true,
      name: true,
      email: true,
      image: true,
      username: true,
      balance: true,
      totalPnl: true,
      totalBets: true,
      winRate: true,
      createdAt: true,
    },
    orderBy: { totalPnl: "desc" },
    take: 100,
  });

  const ranked = users.map((u, i) => ({
    ...u,
    rank: i + 1,
  }));

  const currentUserIndex = ranked.findIndex((u) => u.id === currentUser?.id);

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl lg:text-3xl font-bold mb-1" style={{ color: "var(--text-primary)", letterSpacing: "-0.5px" }}>
          Leaderboard
        </h1>
        <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
          Top traders ranked by total P&L
        </p>
      </div>

      {/* Top 3 podium */}
      {ranked.length >= 3 && (
        <div className="hidden sm:grid grid-cols-3 gap-4 mb-8">
          {[ranked[1], ranked[0], ranked[2]].map((u, i) => {
            const actualRank = i === 0 ? 2 : i === 1 ? 1 : 3;
            const isCenter = actualRank === 1;
            const medal = actualRank === 1 ? "🥇" : actualRank === 2 ? "🥈" : "🥉";
            return (
              <div
                key={u.id}
                className={`rounded-2xl p-5 text-center ${isCenter ? "" : "mt-6"} ${u.id === currentUser?.id ? "ring-1" : ""}`}
                style={{
                  background: isCenter
                    ? "linear-gradient(145deg, rgba(139,92,246,0.15), rgba(217,70,239,0.08))"
                    : "var(--bg-card)",
                  border: isCenter
                    ? "1px solid rgba(139,92,246,0.3)"
                    : "1px solid var(--border-color)",
                  ...(u.id === currentUser?.id
                    ? { boxShadow: "0 0 0 1px rgba(139,92,246,0.5)" }
                    : {}),
                }}
              >
                <div className="text-2xl font-bold mb-3">{medal}</div>
                {u.image ? (
                  <Image
                    src={u.image}
                    alt={u.name || "User"}
                    width={40}
                    height={40}
                    className="rounded-full mx-auto mb-2"
                  />
                ) : (
                  <div
                    className="w-10 h-10 rounded-full flex items-center justify-center mx-auto mb-2 text-sm font-bold text-white"
                    style={{ background: "linear-gradient(135deg, #8b5cf6, #d946ef)" }}
                  >
                    {(u.name || u.email || "?")[0].toUpperCase()}
                  </div>
                )}
                <p className="text-sm font-semibold truncate" style={{ color: "var(--text-primary)" }}>
                  {u.name || u.username || u.email?.split("@")[0]}
                </p>
                <p
                  className="text-lg font-bold mt-1"
                  style={{ color: u.totalPnl >= 0 ? "var(--accent-green)" : "var(--accent-red)" }}
                >
                  {u.totalPnl >= 0 ? "+" : ""}
                  {formatCurrency(u.totalPnl)}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* Mobile top-3 (replaces podium on small screens) */}
      {ranked.length >= 3 && (
        <div className="sm:hidden flex gap-3 mb-6">
          {[ranked[0], ranked[1], ranked[2]].map((u) => {
            const medal = u.rank === 1 ? "🥇" : u.rank === 2 ? "🥈" : "🥉";
            return (
              <div key={u.id} className="flex-1 rounded-2xl p-3 text-center" style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)" }}>
                <div className="text-lg mb-1">{medal}</div>
                <p className="text-xs font-semibold truncate" style={{ color: "var(--text-primary)" }}>
                  {u.name || u.username || u.email?.split("@")[0]}
                </p>
                <p className="text-xs font-bold mt-0.5" style={{ color: u.totalPnl >= 0 ? "var(--accent-green)" : "var(--accent-red)" }}>
                  {u.totalPnl >= 0 ? "+" : ""}{formatCurrency(u.totalPnl)}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* Full table */}
      <div
        className="rounded-2xl overflow-hidden"
        style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)" }}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr style={{ borderBottom: "1px solid var(--border-color)" }}>
                {[
                  { label: "Rank", cls: "text-left px-6 py-3 w-12" },
                  { label: "Trader", cls: "text-left px-4 py-3" },
                  { label: "Balance", cls: "text-right px-4 py-3" },
                  { label: "Total Bets", cls: "text-right px-4 py-3" },
                  { label: "Win Rate", cls: "text-right px-4 py-3" },
                  { label: "Total P&L", cls: "text-right px-6 py-3" },
                ].map((h) => (
                  <th
                    key={h.label}
                    className={`${h.cls} text-xs font-medium uppercase tracking-wider`}
                    style={{ color: "var(--text-muted)" }}
                  >
                    {h.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ranked.map((u) => {
                const isCurrentUser = u.id === currentUser?.id;
                return (
                  <tr
                    key={u.id}
                    className={isCurrentUser ? "predix-row-hover" : "predix-row-hover"}
                    style={{
                      background: isCurrentUser ? "rgba(139,92,246,0.05)" : "",
                      borderLeft: isCurrentUser ? "2px solid var(--accent-purple)" : "",
                    }}
                  >
                    <td className="px-6 py-4">
                      <span
                        className="text-sm font-bold"
                        style={{
                          color:
                            u.rank === 1
                              ? "#fbbf24"
                              : u.rank === 2
                              ? "#9ca3af"
                              : u.rank === 3
                              ? "#cd7f32"
                              : "var(--text-muted)",
                        }}
                      >
                        #{u.rank}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-3">
                        {u.image ? (
                          <Image
                            src={u.image}
                            alt={u.name || "User"}
                            width={28}
                            height={28}
                            className="rounded-full shrink-0"
                          />
                        ) : (
                          <div
                            className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 text-xs font-bold text-white"
                            style={{ background: "linear-gradient(135deg, #8b5cf6, #d946ef)" }}
                          >
                            {(u.name || u.email || "?")[0].toUpperCase()}
                          </div>
                        )}
                        <div>
                          <p className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>
                            {u.name || u.username || u.email?.split("@")[0]}
                            {isCurrentUser && (
                              <span className="ml-1.5 text-xs" style={{ color: "var(--accent-purple-light)" }}>
                                (you)
                              </span>
                            )}
                          </p>
                          {u.username && (
                            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                              @{u.username}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-4 text-right" style={{ color: "var(--text-primary)" }}>
                      {formatCurrency(u.balance)}
                    </td>
                    <td className="px-4 py-4 text-right" style={{ color: "var(--text-primary)" }}>
                      {u.totalBets.toLocaleString()}
                    </td>
                    <td className="px-4 py-4 text-right">
                      <span
                        style={{
                          color:
                            u.winRate >= 0.55
                              ? "var(--accent-green)"
                              : u.winRate >= 0.45
                              ? "var(--accent-amber)"
                              : "var(--accent-red)",
                        }}
                      >
                        {(u.winRate * 100).toFixed(1)}%
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right font-semibold">
                      <span style={{ color: u.totalPnl >= 0 ? "var(--accent-green)" : "var(--accent-red)" }}>
                        {u.totalPnl >= 0 ? "+" : ""}
                        {formatCurrency(u.totalPnl)}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {ranked.length === 0 && (
          <div className="px-6 py-12 text-center text-sm" style={{ color: "var(--text-muted)" }}>
            No traders yet. Be the first to place a bet!
          </div>
        )}
      </div>

      {/* Current user position if far down */}
      {currentUserIndex >= 10 && (
        <div
          className="mt-4 p-4 rounded-2xl"
          style={{
            background: "rgba(139,92,246,0.06)",
            border: "1px solid rgba(139,92,246,0.2)",
          }}
        >
          <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
            Your position:{" "}
            <span className="font-bold" style={{ color: "var(--accent-purple-light)" }}>
              #{ranked[currentUserIndex].rank}
            </span>
          </p>
        </div>
      )}
    </div>
  );
}
