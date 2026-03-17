"use client";

import { useState, useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import Image from "next/image";

interface UserProfile {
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
}

function formatCurrency(v: number): string {
  return v.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });
}

export default function SettingsPage() {
  const { data: session, status, update: updateSession } = useSession();
  const router = useRouter();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  // Form state
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [imagePreview, setImagePreview] = useState("");

  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (status !== "loading" && !session) {
      router.replace("/login");
    }
  }, [session, status, router]);

  useEffect(() => {
    fetch("/api/user/profile")
      .then((r) => r.json())
      .then((data) => {
        if (data.user) {
          setProfile(data.user);
          setName(data.user.name || "");
          setUsername(data.user.username || "");
          setImageUrl(data.user.image || "");
          setImagePreview(data.user.image || "");
        }
      })
      .finally(() => setLoading(false));
  }, []);

  function handleImageUrlChange(url: string) {
    setImageUrl(url);
    setImagePreview(url);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      const res = await fetch("/api/user/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          username: username || "",
          image: imageUrl || "",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save");

      setProfile((p) => p ? { ...p, ...data.user } : p);
      setImagePreview(data.user.image || "");
      await updateSession(); // refresh NextAuth session
      setSuccess("Profile updated successfully!");
      setTimeout(() => setSuccess(""), 3000);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  }

  const initials = (name || profile?.email || "U")[0].toUpperCase();

  if (loading) {
    return (
      <div className="p-8 max-w-2xl mx-auto">
        <div className="space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-16 rounded-2xl animate-pulse" style={{ background: "var(--bg-card)" }} />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-2xl mx-auto">
      {/* Header */}
      <div className="mb-6 lg:mb-8">
        <h1 className="text-2xl lg:text-3xl font-bold mb-1" style={{ color: "var(--text-primary)", letterSpacing: "-0.5px" }}>
          Settings
        </h1>
        <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
          Manage your profile and account preferences
        </p>
      </div>

      {/* Profile card */}
      <div
        className="rounded-2xl overflow-hidden mb-6"
        style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)" }}
      >
        <div
          className="px-6 py-4"
          style={{ borderBottom: "1px solid var(--border-color)" }}
        >
          <h2 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
            Profile
          </h2>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-6">
          {/* Avatar preview + upload */}
          <div className="flex items-center gap-6">
            <div className="relative shrink-0">
              {imagePreview ? (
                <Image
                  src={imagePreview}
                  alt="Profile"
                  width={80}
                  height={80}
                  className="rounded-full object-cover"
                  onError={() => setImagePreview("")}
                />
              ) : (
                <div
                  className="w-20 h-20 rounded-full flex items-center justify-center text-2xl font-bold text-white"
                  style={{ background: "var(--gradient-purple)" }}
                >
                  {initials}
                </div>
              )}
              <div
                className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full flex items-center justify-center"
                style={{
                  background: "var(--gradient-purple)",
                  boxShadow: "0 0 0 2px var(--bg-card)",
                }}
              >
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                  <path d="M9 1.5L10.5 3L4.5 9L1.5 9L1.5 6L7.5 0L9 1.5Z" stroke="white" strokeWidth="1.2" strokeLinejoin="round" />
                </svg>
              </div>
            </div>

            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold mb-0.5" style={{ color: "var(--text-primary)" }}>
                {profile?.name || "No name set"}
              </p>
              <p className="text-xs mb-3" style={{ color: "var(--text-muted)" }}>
                {profile?.email}
              </p>
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                Member since{" "}
                {profile?.createdAt
                  ? new Date(profile.createdAt).toLocaleDateString("en-US", { month: "long", year: "numeric" })
                  : "—"}
              </p>
            </div>
          </div>

          {/* Name */}
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
              Display Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              className="w-full rounded-xl px-4 py-2.5 text-sm outline-none transition-all"
              style={{
                background: "var(--bg-input)",
                border: "1px solid var(--border-color)",
                color: "var(--text-primary)",
              }}
              onFocus={(e) => ((e.currentTarget as HTMLElement).style.borderColor = "var(--border-glow)")}
              onBlur={(e) => ((e.currentTarget as HTMLElement).style.borderColor = "var(--border-color)")}
            />
          </div>

          {/* Username */}
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
              Username
            </label>
            <div className="relative">
              <span
                className="absolute left-4 top-1/2 -translate-y-1/2 text-sm"
                style={{ color: "var(--text-muted)" }}
              >
                @
              </span>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
                placeholder="yourhandle"
                maxLength={20}
                className="w-full rounded-xl pl-8 pr-4 py-2.5 text-sm outline-none transition-all"
                style={{
                  background: "var(--bg-input)",
                  border: "1px solid var(--border-color)",
                  color: "var(--text-primary)",
                }}
                onFocus={(e) => ((e.currentTarget as HTMLElement).style.borderColor = "var(--border-glow)")}
                onBlur={(e) => ((e.currentTarget as HTMLElement).style.borderColor = "var(--border-color)")}
              />
            </div>
            <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>
              3–20 characters. Letters, numbers, underscores only.
            </p>
          </div>

          {/* Profile picture URL */}
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
              Profile Picture URL
            </label>
            <input
              type="url"
              value={imageUrl}
              onChange={(e) => handleImageUrlChange(e.target.value)}
              placeholder="https://example.com/your-photo.jpg"
              className="w-full rounded-xl px-4 py-2.5 text-sm outline-none transition-all"
              style={{
                background: "var(--bg-input)",
                border: "1px solid var(--border-color)",
                color: "var(--text-primary)",
              }}
              onFocus={(e) => ((e.currentTarget as HTMLElement).style.borderColor = "var(--border-glow)")}
              onBlur={(e) => ((e.currentTarget as HTMLElement).style.borderColor = "var(--border-color)")}
            />
            <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>
              Paste a direct image URL. Leave blank to use your initials.
            </p>
          </div>

          {/* Feedback */}
          {success && (
            <div
              className="p-3 rounded-xl text-sm"
              style={{ background: "rgba(52,211,153,0.08)", border: "1px solid rgba(52,211,153,0.2)", color: "var(--accent-green)" }}
            >
              ✓ {success}
            </div>
          )}
          {error && (
            <div
              className="p-3 rounded-xl text-sm"
              style={{ background: "rgba(248,113,113,0.08)", border: "1px solid rgba(248,113,113,0.2)", color: "var(--accent-red)" }}
            >
              {error}
            </div>
          )}

          {/* Save button */}
          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 rounded-xl text-sm font-semibold text-white transition-all duration-200 hover:-translate-y-0.5 disabled:opacity-60"
            style={{
              background: "var(--gradient-purple)",
              boxShadow: "0 4px 16px rgba(139,92,246,0.3)",
            }}
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </form>
      </div>

      {/* Stats card */}
      {profile && (
        <div
          className="rounded-2xl overflow-hidden"
          style={{ background: "var(--bg-card)", border: "1px solid var(--border-color)" }}
        >
          <div
            className="px-6 py-4"
            style={{ borderBottom: "1px solid var(--border-color)" }}
          >
            <h2 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
              Account Stats
            </h2>
          </div>
          <div className="p-6 grid grid-cols-2 gap-4">
            {[
              { label: "Cash Balance", value: formatCurrency(profile.balance) },
              { label: "Total P&L", value: formatCurrency(profile.totalPnl), positive: profile.totalPnl >= 0 },
              { label: "Total Bets", value: profile.totalBets.toString() },
              { label: "Win Rate", value: `${(profile.winRate * 100).toFixed(1)}%` },
            ].map(({ label, value, positive }) => (
              <div
                key={label}
                className="p-4 rounded-xl"
                style={{ background: "rgba(255,255,255,0.02)", border: "1px solid var(--border-color)" }}
              >
                <p className="text-xs mb-1" style={{ color: "var(--text-muted)" }}>{label}</p>
                <p
                  className="text-lg font-bold"
                  style={{
                    color: positive === true
                      ? "var(--accent-green)"
                      : positive === false
                      ? "var(--accent-red)"
                      : "var(--text-primary)",
                  }}
                >
                  {value}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
