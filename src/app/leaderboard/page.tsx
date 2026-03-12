import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db/client";
import Image from "next/image";

function formatCurrency(v: number): string {
  return v.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

export default async function LeaderboardPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) redirect("/login");

  const currentUser = await prisma.user.findUnique({
    where: { email: session.user.email },
    select: { id: true },
  });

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
    roi: u.totalBets > 0 ? u.totalPnl / (u.totalBets * 25) : 0, // rough ROI estimate
  }));

  const currentUserIndex = ranked.findIndex((u) => u.id === currentUser?.id);

  return (
    <div className="p-8 max-w-4xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-[#e8ecf4] mb-1">Leaderboard</h1>
        <p className="text-[#8892a4] text-sm">Top traders ranked by total P&L</p>
      </div>

      {/* Top 3 podium */}
      {ranked.length >= 3 && (
        <div className="grid grid-cols-3 gap-4 mb-8">
          {[ranked[1], ranked[0], ranked[2]].map((u, i) => {
            const actualRank = i === 0 ? 2 : i === 1 ? 1 : 3;
            const isCenter = actualRank === 1;
            return (
              <div
                key={u.id}
                className={`rounded-2xl border p-5 text-center ${
                  isCenter
                    ? "bg-[rgba(79,255,176,0.06)] border-[rgba(79,255,176,0.2)] mt-0"
                    : "bg-[#0e1117] border-[#1e2535] mt-6"
                } ${u.id === currentUser?.id ? "ring-1 ring-[#4fffb0]" : ""}`}
              >
                <div className="text-2xl font-bold mb-2">
                  {actualRank === 1 ? "🥇" : actualRank === 2 ? "🥈" : "🥉"}
                </div>
                {u.image ? (
                  <Image
                    src={u.image}
                    alt={u.name || "User"}
                    width={40}
                    height={40}
                    className="rounded-full mx-auto mb-2"
                  />
                ) : (
                  <div className="w-10 h-10 bg-[#1e2535] rounded-full flex items-center justify-center mx-auto mb-2">
                    <span className="text-sm font-bold text-[#8892a4]">
                      {(u.name || u.email || "?")[0].toUpperCase()}
                    </span>
                  </div>
                )}
                <p className="text-sm font-semibold text-[#e8ecf4] truncate">
                  {u.name || u.username || u.email?.split("@")[0]}
                </p>
                <p
                  className="text-lg font-bold mt-1"
                  style={{ color: u.totalPnl >= 0 ? "#4fffb0" : "#ff6b6b" }}
                >
                  {u.totalPnl >= 0 ? "+" : ""}
                  {formatCurrency(u.totalPnl)}
                </p>
              </div>
            );
          })}
        </div>
      )}

      {/* Full table */}
      <div className="bg-[#0e1117] border border-[#1e2535] rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#1e2535]">
                <th className="text-left px-6 py-3 text-xs font-medium text-[#4a5568] uppercase tracking-wider w-12">Rank</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-[#4a5568] uppercase tracking-wider">Trader</th>
                <th className="text-right px-4 py-3 text-xs font-medium text-[#4a5568] uppercase tracking-wider">Balance</th>
                <th className="text-right px-4 py-3 text-xs font-medium text-[#4a5568] uppercase tracking-wider">Total Bets</th>
                <th className="text-right px-4 py-3 text-xs font-medium text-[#4a5568] uppercase tracking-wider">Win Rate</th>
                <th className="text-right px-6 py-3 text-xs font-medium text-[#4a5568] uppercase tracking-wider">Total P&L</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#151c28]">
              {ranked.map((u) => {
                const isCurrentUser = u.id === currentUser?.id;
                return (
                  <tr
                    key={u.id}
                    className={`transition-colors ${
                      isCurrentUser
                        ? "bg-[rgba(79,255,176,0.05)] border-l-2 border-l-[#4fffb0]"
                        : "hover:bg-[#141920]"
                    }`}
                  >
                    <td className="px-6 py-4">
                      <span
                        className={`text-sm font-bold ${
                          u.rank === 1
                            ? "text-[#f59e0b]"
                            : u.rank === 2
                            ? "text-[#9ca3af]"
                            : u.rank === 3
                            ? "text-[#cd7f32]"
                            : "text-[#4a5568]"
                        }`}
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
                          <div className="w-7 h-7 bg-[#1e2535] rounded-full flex items-center justify-center shrink-0">
                            <span className="text-xs font-semibold text-[#8892a4]">
                              {(u.name || u.email || "?")[0].toUpperCase()}
                            </span>
                          </div>
                        )}
                        <div>
                          <p className="text-sm font-medium text-[#e8ecf4]">
                            {u.name || u.username || u.email?.split("@")[0]}
                            {isCurrentUser && (
                              <span className="ml-1.5 text-xs text-[#4fffb0]">(you)</span>
                            )}
                          </p>
                          {u.username && (
                            <p className="text-xs text-[#4a5568]">@{u.username}</p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-4 text-right text-[#e8ecf4]">
                      {formatCurrency(u.balance)}
                    </td>
                    <td className="px-4 py-4 text-right text-[#e8ecf4]">
                      {u.totalBets.toLocaleString()}
                    </td>
                    <td className="px-4 py-4 text-right">
                      <span
                        style={{
                          color: u.winRate >= 0.55 ? "#4fffb0" : u.winRate >= 0.45 ? "#f59e0b" : "#ff6b6b",
                        }}
                      >
                        {(u.winRate * 100).toFixed(1)}%
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right font-semibold">
                      <span style={{ color: u.totalPnl >= 0 ? "#4fffb0" : "#ff6b6b" }}>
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
          <div className="px-6 py-12 text-center text-[#4a5568] text-sm">
            No traders yet. Be the first to place a bet!
          </div>
        )}
      </div>

      {/* Current user position if far down */}
      {currentUserIndex >= 10 && (
        <div className="mt-4 p-4 bg-[rgba(79,255,176,0.06)] border border-[rgba(79,255,176,0.2)] rounded-2xl">
          <p className="text-sm text-[#8892a4]">
            Your position:{" "}
            <span className="font-bold text-[#4fffb0]">#{ranked[currentUserIndex].rank}</span>
          </p>
        </div>
      )}
    </div>
  );
}
