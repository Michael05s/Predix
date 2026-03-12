interface ConfidenceBadgeProps {
  confidence: "low" | "medium" | "high";
}

interface RecommendationBadgeProps {
  recommendation: "buy_yes" | "buy_no" | "pass";
}

const CONFIDENCE_STYLES: Record<string, { color: string; bg: string; label: string }> = {
  low: { color: "#8892a4", bg: "rgba(136,146,164,0.12)", label: "Low" },
  medium: { color: "#f59e0b", bg: "rgba(245,158,11,0.12)", label: "Medium" },
  high: { color: "#4fffb0", bg: "rgba(79,255,176,0.12)", label: "High" },
};

const REC_STYLES: Record<string, { color: string; bg: string; label: string }> = {
  buy_yes: { color: "#4fffb0", bg: "rgba(79,255,176,0.12)", label: "BUY YES" },
  buy_no: { color: "#ff6b6b", bg: "rgba(255,107,107,0.12)", label: "BUY NO" },
  pass: { color: "#8892a4", bg: "rgba(136,146,164,0.08)", label: "PASS" },
};

export function ConfidenceBadge({ confidence }: ConfidenceBadgeProps) {
  const style = CONFIDENCE_STYLES[confidence] || CONFIDENCE_STYLES.low;
  return (
    <span
      className="inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full"
      style={{ color: style.color, background: style.bg }}
    >
      <span
        className="w-1.5 h-1.5 rounded-full"
        style={{ background: style.color }}
      />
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
