"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import Image from "next/image";
import { ADMIN_EMAIL } from "@/lib/admin";

const allNavItems = [
  {
    href: "/dashboard",
    label: "Dashboard",
    authOnly: true,
    icon: (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
        <rect x="1" y="1" width="7" height="7" rx="1.5" fill="currentColor" />
        <rect x="10" y="1" width="7" height="7" rx="1.5" fill="currentColor" />
        <rect x="1" y="10" width="7" height="7" rx="1.5" fill="currentColor" />
        <rect x="10" y="10" width="7" height="7" rx="1.5" fill="currentColor" />
      </svg>
    ),
  },
  {
    href: "/markets",
    label: "Markets",
    authOnly: false,
    icon: (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
        <path d="M2 13L6 8L9.5 11L13 5L16 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    href: "/portfolio",
    label: "Portfolio",
    authOnly: false,
    icon: (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
        <rect x="1" y="5" width="16" height="12" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
        <path d="M6 5V4C6 2.9 6.9 2 8 2H10C11.1 2 12 2.9 12 4V5" stroke="currentColor" strokeWidth="1.5" />
        <path d="M1 9H17" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    ),
  },
  {
    href: "/leaderboard",
    label: "Leaderboard",
    authOnly: true,
    icon: (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
        <rect x="1" y="9" width="4" height="8" rx="1" fill="currentColor" />
        <rect x="7" y="5" width="4" height="12" rx="1" fill="currentColor" />
        <rect x="13" y="1" width="4" height="16" rx="1" fill="currentColor" />
      </svg>
    ),
  },
  {
    href: "/agent",
    label: "AI Agent",
    authOnly: false,
    icon: (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
        <circle cx="9" cy="9" r="7.25" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="6.5" cy="7.5" r="1" fill="currentColor" />
        <circle cx="11.5" cy="7.5" r="1" fill="currentColor" />
        <path d="M6 12C6 12 7 13.5 9 13.5C11 13.5 12 12 12 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    href: "/settings",
    label: "Settings",
    authOnly: true,
    icon: (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
        <circle cx="9" cy="9" r="2.5" stroke="currentColor" strokeWidth="1.5" />
        <path d="M9 1.5V3M9 15V16.5M1.5 9H3M15 9H16.5M3.2 3.2L4.27 4.27M13.73 13.73L14.8 14.8M3.2 14.8L4.27 13.73M13.73 4.27L14.8 3.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    ),
  },
];

export function PredixLogo({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const scales = { sm: { icon: 28, font: "18px", arrow: 14 }, md: { icon: 36, font: "22px", arrow: 18 }, lg: { icon: 48, font: "28px", arrow: 24 } };
  const s = scales[size];
  return (
    <div className="flex items-center gap-2.5">
      {/* Icon mark — rounded square with upward arrow */}
      <div
        style={{
          width: s.icon, height: s.icon,
          borderRadius: s.icon * 0.28,
          display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
          background: "linear-gradient(135deg, #7c3aed 0%, #8b5cf6 50%, #a78bfa 100%)",
          boxShadow: "0 0 20px rgba(139,92,246,0.35)",
        }}
      >
        <svg width={s.arrow} height={s.arrow} viewBox="0 0 18 18" fill="none">
          {/* Trending line */}
          <path d="M2 13L6.5 8L10 11L16 4" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          {/* Arrow head */}
          <path d="M12.5 4H16V7.5" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      {/* Wordmark */}
      <span
        style={{
          fontSize: s.font,
          fontWeight: 800,
          letterSpacing: "-0.5px",
          lineHeight: 1,
          background: "linear-gradient(135deg, #a78bfa 0%, #d946ef 100%)",
          WebkitBackgroundClip: "text",
          WebkitTextFillColor: "transparent",
          backgroundClip: "text",
        }}
      >
        Predix
      </span>
    </div>
  );
}

export function Sidebar({ onClose }: { onClose?: () => void }) {
  const pathname = usePathname();
  const { data: session } = useSession();
  const isAdmin = session?.user?.email === ADMIN_EMAIL;
  const navItems = session ? allNavItems : allNavItems.filter((i) => !i.authOnly);

  return (
    <aside
      className="w-64 shrink-0 flex flex-col h-screen overflow-hidden relative"
      style={{
        background: "var(--bg-sidebar)",
        borderRight: "1px solid var(--border-color)",
      }}
    >
      {/* Top glow */}
      <div
        className="absolute top-0 left-0 right-0 pointer-events-none"
        style={{
          height: 200,
          background: "radial-gradient(ellipse at 50% -20%, rgba(139,92,246,0.08) 0%, transparent 70%)",
        }}
      />

      {/* Logo + mobile close button */}
      <div className="px-5 py-5 relative z-10 flex items-center justify-between">
        <Link href="/dashboard" className="flex items-center gap-2.5" onClick={onClose}>
          <PredixLogo />
        </Link>
        {onClose && (
          <button
            onClick={onClose}
            className="md:hidden p-1.5 rounded-lg transition-colors"
            style={{ color: "var(--text-muted)" }}
            aria-label="Close menu"
          >
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
              <path d="M14 4L4 14M4 4L14 14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
        )}
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-4 pb-4 flex flex-col gap-1 relative z-10 overflow-y-auto">
        <p
          className="text-xs font-semibold uppercase tracking-widest px-3 mb-2"
          style={{ color: "var(--text-muted)", letterSpacing: "1.5px" }}
        >
          Menu
        </p>
        {navItems.map((item) => {
          const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onClose}
              className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200"
              style={
                isActive
                  ? {
                      background: "var(--gradient-purple)",
                      color: "#fff",
                      boxShadow: "0 4px 16px rgba(139,92,246,0.35)",
                    }
                  : {
                      color: "var(--text-secondary)",
                    }
              }
              onMouseEnter={(e) => {
                if (!isActive) {
                  (e.currentTarget as HTMLElement).style.background = "rgba(139,92,246,0.08)";
                  (e.currentTarget as HTMLElement).style.color = "var(--text-primary)";
                }
              }}
              onMouseLeave={(e) => {
                if (!isActive) {
                  (e.currentTarget as HTMLElement).style.background = "";
                  (e.currentTarget as HTMLElement).style.color = "var(--text-secondary)";
                }
              }}
            >
              <span className="w-5 h-5 flex items-center justify-center shrink-0">
                {item.icon}
              </span>
              {item.label}
            </Link>
          );
        })}

        {/* Admin link — only visible to owner */}
        {isAdmin && (() => {
          const isActive = pathname === "/admin" || pathname.startsWith("/admin/");
          return (
            <>
              <p
                className="text-xs font-semibold uppercase tracking-widest px-3 mt-3 mb-1"
                style={{ color: "var(--text-muted)", letterSpacing: "1.5px" }}
              >
                Owner
              </p>
              <Link
                href="/admin"
                onClick={onClose}
                className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200"
                style={
                  isActive
                    ? { background: "rgba(248,113,113,0.15)", color: "var(--accent-red)", boxShadow: "0 4px 16px rgba(248,113,113,0.2)" }
                    : { color: "var(--text-secondary)" }
                }
                onMouseEnter={(e) => {
                  if (!isActive) {
                    (e.currentTarget as HTMLElement).style.background = "rgba(248,113,113,0.08)";
                    (e.currentTarget as HTMLElement).style.color = "var(--accent-red)";
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isActive) {
                    (e.currentTarget as HTMLElement).style.background = "";
                    (e.currentTarget as HTMLElement).style.color = "var(--text-secondary)";
                  }
                }}
              >
                <span className="w-5 h-5 flex items-center justify-center shrink-0">
                  <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
                    <circle cx="9" cy="6" r="3" stroke="currentColor" strokeWidth="1.5" />
                    <path d="M2 16c0-3.3 3.1-6 7-6s7 2.7 7 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                    <path d="M14 9l1.5 1.5L17 9" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </span>
                Admin Panel
              </Link>
            </>
          );
        })()}
      </nav>

      {/* CTA Box — AI promo for auth users, sign-in prompt for guests */}
      <div className="px-4 pb-4 relative z-10">
        {session ? (
          <div
            className="animate-float rounded-2xl p-5 text-center relative overflow-hidden"
            style={{
              background: "linear-gradient(145deg, rgba(139,92,246,0.25), rgba(217,70,239,0.15))",
              border: "1px solid rgba(139,92,246,0.2)",
            }}
          >
            <div
              className="absolute pointer-events-none"
              style={{ top: -30, right: -30, width: 80, height: 80, background: "radial-gradient(circle, rgba(139,92,246,0.3) 0%, transparent 70%)" }}
            />
            <div
              className="w-11 h-11 rounded-full flex items-center justify-center text-xl mx-auto mb-3"
              style={{ background: "var(--gradient-purple)", boxShadow: "0 0 24px rgba(139,92,246,0.4)" }}
            >
              🧠
            </div>
            <p className="text-sm font-bold mb-1" style={{ color: "var(--text-primary)" }}>Predict with AI</p>
            <p className="text-xs mb-3 leading-relaxed" style={{ color: "var(--text-secondary)" }}>Get AI-powered insights</p>
            <Link
              href="/agent"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white transition-all duration-200 hover:-translate-y-0.5"
              style={{ background: "var(--gradient-purple)", boxShadow: "0 4px 16px rgba(139,92,246,0.35)" }}
            >
              ✦ Try AI Now
            </Link>
          </div>
        ) : (
          <div
            className="rounded-2xl p-5 text-center"
            style={{ background: "rgba(139,92,246,0.08)", border: "1px solid rgba(139,92,246,0.2)" }}
          >
            <p className="text-sm font-semibold mb-1" style={{ color: "var(--text-primary)" }}>Ready to trade?</p>
            <p className="text-xs mb-3" style={{ color: "var(--text-secondary)" }}>Get $1,000 in virtual funds free</p>
            <Link
              href="/login"
              className="block w-full py-2 rounded-xl text-xs font-semibold text-white text-center transition-all hover:-translate-y-0.5"
              style={{ background: "var(--gradient-purple)", boxShadow: "0 4px 16px rgba(139,92,246,0.35)" }}
            >
              Sign In Free →
            </Link>
          </div>
        )}
      </div>

      {/* User section */}
      {session?.user && (
        <div
          className="px-4 py-3 relative z-10"
          style={{ borderTop: "1px solid var(--border-color)" }}
        >
          <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl group cursor-pointer transition-all duration-200 hover:bg-[rgba(139,92,246,0.06)]">
            {session.user.image ? (
              <Image
                src={session.user.image}
                alt={session.user.name || "User"}
                width={32}
                height={32}
                className="rounded-full shrink-0"
              />
            ) : (
              <div
                className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-xs font-bold text-white"
                style={{ background: "linear-gradient(135deg, #8b5cf6, #d946ef)" }}
              >
                {(session.user.name || session.user.email || "U")[0].toUpperCase()}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate" style={{ color: "var(--text-primary)" }}>
                {session.user.name || "User"}
              </p>
              <p className="text-xs truncate" style={{ color: "var(--text-muted)" }}>
                {session.user.email}
              </p>
            </div>
            <button
              onClick={() => signOut({ callbackUrl: "/login" })}
              className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded-lg"
              style={{ color: "var(--text-muted)" }}
              title="Sign out"
            >
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M5 2H2.5C2.2 2 2 2.2 2 2.5V11.5C2 11.8 2.2 12 2.5 12H5M9 10L12 7L9 4M4 7H12" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
