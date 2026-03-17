"use client";

import { useState, useEffect } from "react";
import Image from "next/image";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { ADMIN_EMAIL } from "@/lib/admin";

interface AdminUser {
  id: string;
  name: string | null;
  email: string;
  image: string | null;
  username: string | null;
  balance: number;
  totalPnl: number;
  totalBets: number;
  winRate: number;
  createdAt: string;
  _count: { positions: number; transactions: number };
}

function formatCurrency(v: number): string {
  return v.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
}

function timeAgo(date: string): string {
  const sec = Math.floor((Date.now() - new Date(date).getTime()) / 1000);
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`;
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`;
  return `${Math.floor(sec / 86400)}d ago`;
}

export default function AdminPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");

  // Client-side admin guard
  useEffect(() => {
    if (status === "loading") return;
    if (session?.user?.email !== ADMIN_EMAIL) {
      router.replace("/dashboard");
    }
  }, [session, status, router]);

  useEffect(() => {
    if (session?.user?.email === ADMIN_EMAIL) loadUsers();
  }, [session]);

  async function loadUsers() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/users");
      if (!res.ok) throw new Error("Forbidden");
      const data = await res.json();
      setUsers(data.users || []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function deleteUser(userId: string) {
    setDeletingId(userId);
    setError("");
    try {
      const res = await fetch("/api/admin/users", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to delete");
      setUsers((prev) => prev.filter((u) => u.id !== userId));
      setConfirmId(null);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setDeletingId(null);
    }
  }

  if (status === "loading" || session?.user?.email !== ADMIN_EMAIL) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="w-8 h-8 border-2 border-t-transparent rounded-full animate-spin" style={{ borderColor: "var(--accent-purple)" }} />
      </div>
    );
  }

  const filtered = users.filter(
    (u) =>
      u.email.toLowerCase().includes(search.toLowerCase()) ||
      (u.name || "").toLowerCase().includes(search.toLowerCase()) ||
      (u.username || "").toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <h1 className="text-2xl lg:text-3xl font-bold" style={{ color: "var(--text-primary)", letterSpacing: "-0.5px" }}>
              Admin Panel
            </h1>
            <span
              className="text-xs font-bold px-2 py-0.5 rounded-full"
              style={{ background: "rgba(248,113,113,0.15)", color: "var(--accent-red)", border: "1px solid rgba(248,113,113,0.3)" }}
            >
              OWNER ONLY
            </span>
          </div>
          <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
            {users.length} registered users
          </p>
        </div>

        {/* Search */}
        <div className="relative">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "var(--text-muted)" }} width="14" height="14" viewBox="0 0 14 14" fill="none">
            <circle cx="6" cy="6" r="4.5" stroke="currentColor" strokeWidth="1.4" />
            <path d="M10 10L13 13" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search users..."
            className="rounded-xl pl-9 pr-4 py-2 text-sm outline-none"
            style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border-color)",
              color: "var(--text-primary)",
              width: 220,
            }}
            onFocus={(e) => ((e.currentTarget as HTMLElement).style.borderColor = "var(--border-glow)")}
            onBlur={(e) => ((e.currentTarget as HTMLElement).style.borderColor = "var(--border-color)")}
          />
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-4 gap-4 mb-8">
        {[
          { label: "Total Users", value: users.length },
          { label: "Total Bets", value: users.reduce((s, u) => s + u.totalBets, 0) },
          { label: "Total Balance", value: formatCurrency(users.reduce((s, u) => s + u.balance, 0)) },
          { label: "Total P&L", value: formatCurrency(users.reduce((s, u) => s + u.totalPnl, 0)) },
        ].map(({ label, value }) => (
          <div
            key={label}
            className="rounded-2xl p-4"
            style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)" }}
          >
            <p className="text-xs mb-1" style={{ color: "var(--text-muted)" }}>{label}</p>
            <p className="text-xl font-bold" style={{ color: "var(--accent-purple-light)" }}>{value}</p>
          </div>
        ))}
      </div>

      {error && (
        <div className="mb-4 p-4 rounded-xl text-sm" style={{ background: "rgba(248,113,113,0.08)", border: "1px solid rgba(248,113,113,0.2)", color: "var(--accent-red)" }}>
          {error}
        </div>
      )}

      {/* Users table */}
      <div className="rounded-2xl overflow-hidden" style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)" }}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr style={{ borderBottom: "1px solid var(--border-color)" }}>
                {["User", "Balance", "P&L", "Bets", "Positions", "Joined", ""].map((h, i) => (
                  <th
                    key={i}
                    className={`py-3 text-xs font-medium uppercase tracking-wider ${i === 0 ? "text-left px-6" : i === 6 ? "px-6" : "text-right px-4"}`}
                    style={{ color: "var(--text-muted)" }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i}>
                    <td colSpan={7} className="px-6 py-4">
                      <div className="h-8 rounded-lg animate-pulse" style={{ background: "var(--bg-input)" }} />
                    </td>
                  </tr>
                ))
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-sm" style={{ color: "var(--text-muted)" }}>
                    No users found
                  </td>
                </tr>
              ) : (
                filtered.map((u) => {
                  const isMe = u.email === ADMIN_EMAIL;
                  const isConfirming = confirmId === u.id;

                  return (
                    <tr
                      key={u.id}
                      className="predix-row-hover"
                      style={{ background: isMe ? "rgba(139,92,246,0.04)" : "" }}
                    >
                      {/* User */}
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          {u.image ? (
                            <Image src={u.image} alt={u.name || "User"} width={32} height={32} className="rounded-full shrink-0" />
                          ) : (
                            <div
                              className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-xs font-bold text-white"
                              style={{ background: "linear-gradient(135deg, #8b5cf6, #d946ef)" }}
                            >
                              {(u.name || u.email)[0].toUpperCase()}
                            </div>
                          )}
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>
                                {u.name || u.email.split("@")[0]}
                              </p>
                              {isMe && (
                                <span className="text-xs px-1.5 py-0.5 rounded-full font-semibold" style={{ background: "rgba(139,92,246,0.15)", color: "var(--accent-purple-light)" }}>
                                  you
                                </span>
                              )}
                            </div>
                            <p className="text-xs" style={{ color: "var(--text-muted)" }}>{u.email}</p>
                          </div>
                        </div>
                      </td>

                      {/* Balance */}
                      <td className="px-4 py-4 text-right" style={{ color: "var(--text-primary)" }}>
                        {formatCurrency(u.balance)}
                      </td>

                      {/* P&L */}
                      <td className="px-4 py-4 text-right font-semibold" style={{ color: u.totalPnl >= 0 ? "var(--accent-green)" : "var(--accent-red)" }}>
                        {u.totalPnl >= 0 ? "+" : ""}{formatCurrency(u.totalPnl)}
                      </td>

                      {/* Bets */}
                      <td className="px-4 py-4 text-right" style={{ color: "var(--text-primary)" }}>
                        {u.totalBets}
                      </td>

                      {/* Positions */}
                      <td className="px-4 py-4 text-right" style={{ color: "var(--text-primary)" }}>
                        {u._count.positions}
                      </td>

                      {/* Joined */}
                      <td className="px-4 py-4 text-right text-xs" style={{ color: "var(--text-muted)" }}>
                        {timeAgo(u.createdAt)}
                      </td>

                      {/* Actions */}
                      <td className="px-6 py-4 text-right">
                        {isMe ? (
                          <span className="text-xs" style={{ color: "var(--text-muted)" }}>—</span>
                        ) : isConfirming ? (
                          <div className="flex items-center justify-end gap-2">
                            <span className="text-xs" style={{ color: "var(--text-secondary)" }}>Sure?</span>
                            <button
                              onClick={() => deleteUser(u.id)}
                              disabled={deletingId === u.id}
                              className="text-xs font-semibold px-2.5 py-1 rounded-lg transition-all disabled:opacity-50"
                              style={{ background: "rgba(248,113,113,0.15)", color: "var(--accent-red)", border: "1px solid rgba(248,113,113,0.3)" }}
                            >
                              {deletingId === u.id ? "..." : "Delete"}
                            </button>
                            <button
                              onClick={() => setConfirmId(null)}
                              className="text-xs px-2.5 py-1 rounded-lg"
                              style={{ color: "var(--text-muted)", border: "1px solid var(--border-color)" }}
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => setConfirmId(u.id)}
                            className="text-xs font-semibold px-3 py-1.5 rounded-lg transition-all opacity-0 group-hover:opacity-100"
                            style={{ color: "var(--accent-red)", border: "1px solid rgba(248,113,113,0.2)" }}
                            onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.background = "rgba(248,113,113,0.08)")}
                            onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.background = "")}
                          >
                            Delete
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
