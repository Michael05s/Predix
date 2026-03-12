"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession, signOut } from "next-auth/react";
import Image from "next/image";

const navItems = [
  {
    href: "/dashboard",
    label: "Dashboard",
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
    icon: (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
        <path d="M2 13L6 8L9.5 11L13 5L16 8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    href: "/portfolio",
    label: "Portfolio",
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
    icon: (
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
        <circle cx="9" cy="9" r="7.25" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="6.5" cy="7.5" r="1" fill="currentColor" />
        <circle cx="11.5" cy="7.5" r="1" fill="currentColor" />
        <path d="M6 12C6 12 7 13.5 9 13.5C11 13.5 12 12 12 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    ),
  },
];

export function Sidebar() {
  const pathname = usePathname();
  const { data: session } = useSession();

  return (
    <aside className="w-60 shrink-0 bg-[#0a0d13] border-r border-[#1e2535] flex flex-col h-screen">
      {/* Logo */}
      <div className="px-6 py-5 border-b border-[#1e2535]">
        <Link href="/dashboard" className="flex items-center gap-2.5 group">
          <div className="w-7 h-7 bg-[#4fffb0] rounded-lg flex items-center justify-center shrink-0 group-hover:bg-[#3de89d] transition-colors">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M8 1.5L13 6.5H9.5V14.5H6.5V6.5H3L8 1.5Z" fill="#080a0f" />
            </svg>
          </div>
          <span className="text-lg font-bold tracking-widest text-[#e8ecf4]">PREDIX</span>
        </Link>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-0.5">
        {navItems.map((item) => {
          const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 ${
                isActive
                  ? "bg-[rgba(79,255,176,0.1)] text-[#4fffb0]"
                  : "text-[#8892a4] hover:text-[#e8ecf4] hover:bg-[#141920]"
              }`}
            >
              <span className={isActive ? "text-[#4fffb0]" : "text-[#4a5568]"}>{item.icon}</span>
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* User section */}
      {session?.user && (
        <div className="px-3 py-4 border-t border-[#1e2535]">
          <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-[#141920] transition-colors group">
            {session.user.image ? (
              <Image
                src={session.user.image}
                alt={session.user.name || "User"}
                width={32}
                height={32}
                className="rounded-full shrink-0"
              />
            ) : (
              <div className="w-8 h-8 bg-[#1e2535] rounded-full flex items-center justify-center shrink-0">
                <span className="text-xs font-semibold text-[#8892a4]">
                  {(session.user.name || session.user.email || "U")[0].toUpperCase()}
                </span>
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-[#e8ecf4] truncate">
                {session.user.name || "User"}
              </p>
              <p className="text-xs text-[#4a5568] truncate">{session.user.email}</p>
            </div>
            <button
              onClick={() => signOut({ callbackUrl: "/login" })}
              className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded hover:bg-[#1e2535]"
              title="Sign out"
            >
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M5 2H2.5C2.2 2 2 2.2 2 2.5V11.5C2 11.8 2.2 12 2.5 12H5M9 10L12 7L9 4M4 7H12" stroke="#8892a4" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
