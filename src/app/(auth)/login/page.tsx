"use client";

import { signIn, useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export default function LoginPage() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [emailSent, setEmailSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (session) router.push("/dashboard");
  }, [session, router]);

  async function handleGoogleSignIn() {
    setLoading(true);
    await signIn("google", { callbackUrl: "/dashboard" });
  }

  async function handleEmailSignIn(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setLoading(true);
    setError("");
    const res = await signIn("email", { email, redirect: false, callbackUrl: "/dashboard" });
    setLoading(false);
    if (res?.error) {
      setError("Failed to send magic link. Check your email configuration.");
    } else {
      setEmailSent(true);
    }
  }

  if (status === "loading") {
    return (
      <div
        className="min-h-screen flex items-center justify-center"
        style={{ background: "var(--bg-primary)" }}
      >
        <div
          className="w-8 h-8 border-2 border-t-transparent rounded-full animate-spin"
          style={{ borderColor: "var(--accent-purple)" }}
        />
      </div>
    );
  }

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center px-4 relative overflow-hidden"
      style={{ background: "var(--bg-primary)" }}
    >
      {/* Background glows */}
      <div className="absolute inset-0 pointer-events-none">
        <div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full blur-3xl"
          style={{ background: "rgba(139,92,246,0.06)" }}
        />
        <div
          className="absolute top-1/4 right-1/4 w-[300px] h-[300px] rounded-full blur-3xl"
          style={{ background: "rgba(217,70,239,0.04)" }}
        />
      </div>

      <div className="relative w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-10">
          <div className="inline-flex items-center gap-3 mb-4">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center text-xl"
              style={{
                background: "var(--gradient-purple)",
                boxShadow: "0 0 24px rgba(139,92,246,0.4)",
              }}
            >
              ⚡
            </div>
            <span
              className="text-3xl font-bold"
              style={{
                background: "linear-gradient(135deg, #a78bfa, #d946ef)",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
                backgroundClip: "text",
                letterSpacing: "-0.5px",
              }}
            >
              Predix
            </span>
          </div>
          <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
            AI-powered prediction market intelligence
          </p>
        </div>

        {/* Card */}
        <div
          className="rounded-2xl p-8"
          style={{
            background: "var(--bg-card)",
            border: "1px solid var(--border-color)",
            boxShadow: "var(--shadow-card)",
          }}
        >
          <h1 className="text-xl font-semibold mb-1" style={{ color: "var(--text-primary)" }}>
            Sign in to your account
          </h1>
          <p className="text-sm mb-6" style={{ color: "var(--text-secondary)" }}>
            Access AI analysis, portfolio tracking, and automated trading.
          </p>

          {emailSent ? (
            <div className="text-center py-6">
              <div
                className="w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-4"
                style={{ background: "rgba(139,92,246,0.12)" }}
              >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                  <path d="M20 4H4C2.9 4 2 4.9 2 6V18C2 19.1 2.9 20 4 20H20C21.1 20 22 19.1 22 18V6C22 4.9 21.1 4 20 4ZM20 8L12 13L4 8V6L12 11L20 6V8Z" fill="#a78bfa" />
                </svg>
              </div>
              <p className="font-medium mb-1" style={{ color: "var(--text-primary)" }}>
                Check your email
              </p>
              <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
                We sent a magic link to{" "}
                <span style={{ color: "var(--accent-purple-light)" }}>{email}</span>
              </p>
              <button
                onClick={() => { setEmailSent(false); setEmail(""); }}
                className="mt-4 text-sm transition-colors"
                style={{ color: "var(--text-secondary)" }}
                onMouseEnter={(e) => ((e.currentTarget as HTMLElement).style.color = "var(--text-primary)")}
                onMouseLeave={(e) => ((e.currentTarget as HTMLElement).style.color = "var(--text-secondary)")}
              >
                Use a different email
              </button>
            </div>
          ) : (
            <>
              {/* Google Sign In */}
              <button
                onClick={handleGoogleSignIn}
                disabled={loading}
                className="w-full flex items-center justify-center gap-3 font-medium py-3 px-4 rounded-xl transition-all duration-150 disabled:opacity-50 mb-4"
                style={{
                  background: "rgba(255,255,255,0.04)",
                  border: "1px solid var(--border-color)",
                  color: "var(--text-primary)",
                }}
                onMouseEnter={(e) => {
                  (e.currentTarget as HTMLElement).style.borderColor = "var(--border-glow)";
                  (e.currentTarget as HTMLElement).style.background = "rgba(255,255,255,0.06)";
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLElement).style.borderColor = "var(--border-color)";
                  (e.currentTarget as HTMLElement).style.background = "rgba(255,255,255,0.04)";
                }}
              >
                <svg width="20" height="20" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                </svg>
                Continue with Google
              </button>

              {/* Divider */}
              <div className="relative my-5">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full" style={{ borderTop: "1px solid var(--border-color)" }} />
                </div>
                <div className="relative flex justify-center text-sm">
                  <span className="px-3 text-xs" style={{ background: "var(--bg-card)", color: "var(--text-muted)" }}>
                    or continue with email
                  </span>
                </div>
              </div>

              {/* Email Sign In */}
              <form onSubmit={handleEmailSignIn}>
                <div className="mb-3">
                  <label
                    className="block text-xs mb-1.5"
                    htmlFor="email"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    Email address
                  </label>
                  <input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    required
                    className="w-full rounded-xl px-4 py-3 text-sm outline-none transition-all"
                    style={{
                      background: "var(--bg-input)",
                      border: "1px solid var(--border-color)",
                      color: "var(--text-primary)",
                    }}
                    onFocus={(e) => ((e.currentTarget as HTMLElement).style.borderColor = "var(--border-glow)")}
                    onBlur={(e) => ((e.currentTarget as HTMLElement).style.borderColor = "var(--border-color)")}
                  />
                </div>
                {error && (
                  <p className="text-sm mb-3" style={{ color: "var(--accent-red)" }}>{error}</p>
                )}
                <button
                  type="submit"
                  disabled={loading || !email.trim()}
                  className="w-full font-semibold py-3 px-4 rounded-xl transition-all duration-150 disabled:opacity-50 text-white hover:-translate-y-0.5"
                  style={{
                    background: "var(--gradient-purple)",
                    boxShadow: "0 4px 16px rgba(139,92,246,0.35)",
                  }}
                >
                  {loading ? "Sending..." : "Send magic link"}
                </button>
              </form>
            </>
          )}
        </div>

        <p className="text-center text-xs mt-6" style={{ color: "var(--text-muted)" }}>
          By signing in, you agree to our Terms of Service and Privacy Policy.
        </p>
      </div>
    </div>
  );
}
