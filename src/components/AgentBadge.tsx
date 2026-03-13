interface ConfidenceBadgeProps {
  confidence: "low" | "medium" | "high";
}

interface RecommendationBadgeProps {
  recommendation: "buy_yes" | "buy_no" | "pass";
}

const CONFIDENCE_STYLES: Record<string, { color: string; bg: string; label: string }> = {
  low: { color: "#8888a8", bg: "rgba(136,136,168,0.12)", label: "Low" },
  medium: { color: "#fbbf24", bg: "rgba(251,191,36,0.12)", label: "Medium" },
  high: { color: "#34d399", bg: "rgba(52,211,153,0.12)", label: "High" },
};

const REC_STYLES: Record<string, { color: string; bg: string; label: string }> = {
  buy_yes: { color: "#34d399", bg: "rgba(52,211,153,0.12)", label: "BUY YES" },
  buy_no: { color: "#f87171", bg: "rgba(248,113,113,0.12)", label: "BUY NO" },
  pass: { color: "#8888a8", bg: "rgba(136,136,168,0.08)", label: "PASS" },
};

export function ConfidenceBadge({ confidence }: ConfidenceBadgeProps) {
  const style = CONFIDENCE_STYLES[confidence] || CONFIDENCE_STYLES.low;
  return (
    <span
      className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full"
      style={{ color: style.color, background: style.bg }}
    >
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: style.color }} />
      {style.label}
    </span>
  );
}

export function RecommendationBadge({ recommendation }: RecommendationBadgeProps) {
  const style = REC_STYLES[recommendation] || REC_STYLES.pass;
  return (
    <span
      className="inline-flex items-center text-xs font-bold px-2.5 py-0.5 rounded-full tracking-wide"
      style={{ color: style.color, background: style.bg }}
    >
      {style.label}
    </span>
  );
}
