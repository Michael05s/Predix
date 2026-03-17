"use client";

import { signIn } from "next-auth/react";
import { PredixLogo } from "@/components/Sidebar";

export function AuthPromptModal({ onClose, message }: { onClose: () => void; message?: string }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      onClick={onClose}
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0"
        style={{ background: "rgba(0,0,0,0.75)", backdropFilter: "blur(6px)" }}
      />

      {/* Card */}
      <div
        className="relative z-10 rounded-2xl p-8 max-w-sm w-full mx-4 text-center"
        style={{
          background: "var(--bg-card)",
          border: "1px solid rgba(139,92,246,0.25)",
          boxShadow: "0 24px 80px rgba(0,0,0,0.6), 0 0 0 1px rgba(139,92,246,0.1)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Logo */}
        <div className="flex justify-center mb-5">
          <PredixLogo size="md" />
        </div>

        <h2 className="text-xl font-bold mb-2" style={{ color: "var(--text-primary)" }}>
          Sign in to continue
        </h2>
        <p className="text-sm leading-relaxed mb-6" style={{ color: "var(--text-secondary)" }}>
          {message || "Create a free account to start trading on prediction markets with AI-powered insights."}
        </p>

        {/* Google sign in */}
        <button
          onClick={() => signIn("google")}
          className="w-full flex items-center justify-center gap-3 py-3 rounded-xl font-semibold text-white mb-3 transition-all hover:-translate-y-0.5 active:translate-y-0"
          style={{
            background: "var(--gradient-purple)",
            boxShadow: "0 4px 20px rgba(139,92,246,0.4)",
          }}
        >
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none">
            <path d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.875 2.684-6.615z" fill="#4285F4"/>
            <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332C2.438 15.983 5.482 18 9 18z" fill="#34A853"/>
            <path d="M3.964 10.71A5.41 5.41 0 013.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 000 9c0 1.452.348 2.827.957 4.042l3.007-2.332z" fill="#FBBC05"/>
            <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0 5.482 0 2.438 2.017.957 4.958L3.964 6.29C4.672 4.163 6.656 3.58 9 3.58z" fill="#EA4335"/>
          </svg>
          Continue with Google
        </button>

        <button
          onClick={onClose}
          className="w-full text-sm py-2 transition-colors"
          style={{ color: "var(--text-muted)" }}
          onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.color = "var(--text-secondary)")}
          onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.color = "var(--text-muted)")}
        >
          Continue browsing demo
        </button>
      </div>
    </div>
  );
}
