"use client";

import { useSession } from "next-auth/react";
import { signIn } from "next-auth/react";

export function DemoBanner() {
  const { data: session, status } = useSession();
  if (status === "loading" || session) return null;

  return (
    <div
      className="flex items-center justify-between px-4 sm:px-6 py-2 sm:py-2.5 text-sm shrink-0 gap-3"
      style={{
        background: "linear-gradient(90deg, rgba(139,92,246,0.12), rgba(217,70,239,0.08))",
        borderBottom: "1px solid rgba(139,92,246,0.2)",
      }}
    >
      <div className="flex items-center gap-2 min-w-0">
        <span
          className="text-xs font-bold px-2 py-0.5 rounded-full shrink-0"
          style={{ background: "rgba(139,92,246,0.2)", color: "var(--accent-purple-light)" }}
        >
          DEMO
        </span>
        <span className="text-xs sm:text-sm truncate" style={{ color: "var(--text-secondary)" }}>
          <span className="hidden sm:inline">You&apos;re viewing a preview — sign in to trade with real positions</span>
          <span className="sm:hidden">Sign in to start trading</span>
        </span>
      </div>
      <button
        onClick={() => signIn("google")}
        className="px-4 py-1.5 rounded-xl text-white text-xs font-semibold transition-all hover:-translate-y-0.5 shrink-0"
        style={{
          background: "var(--gradient-purple)",
          boxShadow: "0 2px 12px rgba(139,92,246,0.3)",
        }}
      >
        Sign In Free →
      </button>
    </div>
  );
}
