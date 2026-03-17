"use client";

import { useState } from "react";
import { Sidebar, PredixLogo } from "./Sidebar";
import { DemoBanner } from "./DemoBanner";

export function AppShell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Mobile backdrop */}
      {open && (
        <div
          className="fixed inset-0 z-40 md:hidden"
          style={{ background: "rgba(0,0,0,0.65)", backdropFilter: "blur(3px)" }}
          onClick={() => setOpen(false)}
        />
      )}

      {/* Sidebar — off-canvas drawer on mobile, static on desktop */}
      <div
        className={`fixed inset-y-0 left-0 z-50 md:static md:z-auto transition-transform duration-300 ease-in-out md:transition-none ${
          open ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        }`}
      >
        <Sidebar onClose={() => setOpen(false)} />
      </div>

      {/* Main content column */}
      <div
        className="flex-1 flex flex-col overflow-hidden min-w-0"
        style={{ background: "var(--bg-primary)" }}
      >
        {/* Mobile top bar */}
        <div
          className="md:hidden flex items-center justify-between px-4 shrink-0"
          style={{
            height: 56,
            background: "var(--bg-sidebar)",
            borderBottom: "1px solid var(--border-color)",
          }}
        >
          <button
            onClick={() => setOpen(true)}
            className="p-2 -ml-1 rounded-xl transition-colors"
            style={{ color: "var(--text-secondary)" }}
            aria-label="Open menu"
            onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.color = "var(--text-primary)")}
            onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.color = "var(--text-secondary)")}
          >
            <svg width="22" height="22" viewBox="0 0 22 22" fill="none">
              <path d="M3 6H19M3 11H19M3 16H13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>

          <PredixLogo size="sm" />

          {/* Spacer to balance the hamburger */}
          <div style={{ width: 36 }} />
        </div>

        <DemoBanner />

        <main className="flex-1 overflow-y-auto overflow-x-hidden">
          {children}
        </main>
      </div>
    </div>
  );
}
