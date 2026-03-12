// src/lib/agent/analyzer.ts
import Anthropic from "@anthropic-ai/sdk";

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

export interface MarketData {
  id: string;
  platform: "polymarket" | "kalshi" | "manifold";
  title: string;
  description: string;
  category: string;
  yesPrice: number; // 0-1
  volume: number;
  liquidity: number;
  closeDate: Date;
  sourceUrl: string;
}

export interface AgentDecision {
  marketId: string;
  estimatedProb: number;
  marketProb: number;
  edge: number;
  confidence: "low" | "medium" | "high";
  recommendation: "buy_yes" | "buy_no" | "pass";
  rationale: string;
  keyFactors: string[];
  // Superforecaster fields
  baseRate: string;
  biasesConsidered: string[];
  categoryEfficiency: "low" | "medium" | "high";
  kellyFraction: number;
}

// Category efficiency — how hard it is to beat the market in each domain
// low efficiency = more exploitable, high efficiency = market is nearly always right
const CATEGORY_EFFICIENCY: Record<string, "low" | "medium" | "high"> = {
  politics: "low",
  elections: "low",
  government: "low",
  economics: "medium",
  finance: "medium",
  crypto: "medium",
  sports: "high",
  entertainment: "high",
  science: "medium",
  technology: "medium",
  general: "medium",
};

// Minimum edge required to bet, by category efficiency
// Less efficient markets = lower bar needed (edge is more reliable)
const MIN_EDGE_BY_EFFICIENCY = {
  low: 0.06,    // political markets — 6% edge enough
  medium: 0.09, // general — need 9%
  high: 0.13,   // sports/entertainment — need 13% to overcome market efficiency
};

const SYSTEM_PROMPT = `You are a superforecaster-caliber prediction market analyst. Your method follows the research-backed approach used by the best human forecasters, adapted for AI:

STEP 1 — OUTSIDE VIEW (base rates first):
Start with the reference class. What is the historical base rate for this type of event? How often do things like this resolve YES? Never start with the specific details — anchor on the base rate first.

STEP 2 — INSIDE VIEW (specific adjustments):
Now adjust from the base rate using the specific evidence you know about this particular question. What makes this case different from the average? Apply only significant, well-evidenced adjustments.

STEP 3 — BIAS CORRECTIONS:
Systematically check for and correct known forecasting biases:
- Recency bias: Are recent events being overweighted vs. historical patterns?
- Narrative fallacy: Is there a compelling story making this seem more certain than it is?
- Overconfidence: Is the estimate too extreme? Most outcomes cluster near 50%.
- Neglect of base rates: Did step 1 get enough weight?
- Status quo bias: Is the market anchoring too heavily on current state?

STEP 4 — MARKET SKEPTICISM:
Markets are usually right. To bet against the market, you need a specific reason why the crowd is wrong. Identify exactly what information asymmetry or bias you have vs. the market.

STEP 5 — EXTREME PRICE CHECK:
Be very skeptical of markets priced >85% or <15%. The crowd almost never misprices these. If the market says 90% YES and you want to bet NO, you need overwhelming evidence.

RULES:
- Only bet when you have BOTH edge AND a clear reason why the market is wrong
- "I'm not sure" = PASS. Uncertainty is not edge.
- Confidence "high" only when base rates are clear AND specific evidence is strong AND you understand why the market is wrong
- You must respond ONLY with valid JSON. No preamble, no markdown.`;

function getCategoryEfficiency(category: string): "low" | "medium" | "high" {
  const normalized = category.toLowerCase();
  for (const [key, val] of Object.entries(CATEGORY_EFFICIENCY)) {
    if (normalized.includes(key)) return val;
  }
  return "medium";
}

function buildAnalysisPrompt(market: MarketData): string {
  const daysLeft = Math.round(
    (market.closeDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24)
  );
  const efficiency = getCategoryEfficiency(market.category);
  const minEdge = MIN_EDGE_BY_EFFICIENCY[efficiency];
  const isExtreme = market.yesPrice > 0.85 || market.yesPrice < 0.15;

  return `Analyze this prediction market using the 5-step superforecaster method:

MARKET: ${market.title}
DESCRIPTION: ${market.description}
CATEGORY: ${market.category} (market efficiency: ${efficiency})
PLATFORM: ${market.platform}
CURRENT PRICE: YES ${(market.yesPrice * 100).toFixed(1)}% / NO ${((1 - market.yesPrice) * 100).toFixed(1)}%
VOLUME: ${market.volume.toLocaleString()} | LIQUIDITY: ${market.liquidity.toLocaleString()}
DAYS UNTIL RESOLUTION: ${daysLeft}
${isExtreme ? `\n⚠️ EXTREME PRICE WARNING: This market is priced at ${(market.yesPrice * 100).toFixed(0)}%. Require very strong evidence to bet against it.\n` : ""}
CATEGORY NOTE: ${efficiency === "low" ? "Political/governance markets tend to be less efficient — real edge exists here." : efficiency === "high" ? "Sports/entertainment markets are highly efficient — you need a large edge to profit." : "This is a moderately efficient market."}

Follow the 5-step method and respond with ONLY this JSON:
{
  "baseRate": "<1 sentence: what is the historical base rate for this type of event>",
  "outsideViewEstimate": <base rate probability 0.0-1.0>,
  "insideViewAdjustment": <adjustment to apply, e.g. +0.08 or -0.12>,
  "estimatedProb": <final probability after all adjustments, 0.0-1.0>,
  "biasesConsidered": ["<bias1 and how you corrected for it>", "<bias2>"],
  "whyMarketIsWrong": "<specific reason the crowd has mispriced this, or 'no clear reason' if passing>",
  "confidence": "<low|medium|high>",
  "recommendation": "<buy_yes|buy_no|pass>",
  "rationale": "<2-3 sentences summarizing the full reasoning chain>",
  "keyFactors": ["<most important factor>", "<second factor>", "<third factor>"],
  "edge": <estimatedProb - ${market.yesPrice.toFixed(4)}>
}

RECOMMENDATION RULES for this category (${efficiency} efficiency market):
- "buy_yes" ONLY if (estimatedProb - ${market.yesPrice.toFixed(3)}) > ${minEdge} AND confidence is medium or high AND you have a specific reason the market is wrong
- "buy_no" ONLY if (${market.yesPrice.toFixed(3)} - estimatedProb) > ${minEdge} AND confidence is medium or high AND you have a specific reason the market is wrong
- "pass" in all other cases — when in doubt, PASS`;
}

export async function analyzeMarket(market: MarketData): Promise<AgentDecision> {
  const response = await anthropic.messages.create({
    model: "claude-haiku-4-5-20251001",
    max_tokens: 800,
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: buildAnalysisPrompt(market) }],
  });

  const textContent = response.content
    .filter((b) => b.type === "text")
    .map((b) => (b as any).text)
    .join("");

  const clean = textContent.replace(/```json|```/g, "").trim();

  let parsed: any;
  try {
    parsed = JSON.parse(clean);
  } catch {
    console.error("Failed to parse agent response:", textContent);
    return {
      marketId: market.id,
      estimatedProb: market.yesPrice,
      marketProb: market.yesPrice,
      edge: 0,
      confidence: "low",
      recommendation: "pass",
      rationale: "Failed to parse agent response",
      keyFactors: [],
      baseRate: "unknown",
      biasesConsidered: [],
      categoryEfficiency: getCategoryEfficiency(market.category),
      kellyFraction: 0,
    };
  }

  const decision: AgentDecision = {
    marketId: market.id,
    estimatedProb: parsed.estimatedProb,
    marketProb: market.yesPrice,
    edge: parsed.edge,
    confidence: parsed.confidence,
    recommendation: parsed.recommendation,
    rationale: parsed.rationale,
    keyFactors: parsed.keyFactors || [],
    baseRate: parsed.baseRate || "",
    biasesConsidered: parsed.biasesConsidered || [],
    categoryEfficiency: getCategoryEfficiency(market.category),
    kellyFraction: 0,
  };

  // Calculate Kelly fraction for transparency
  decision.kellyFraction = computeKelly(decision);
  return decision;
}

export interface AgentRunConfig {
  userId: string;
  minEdge?: number;
  minConfidence?: "low" | "medium" | "high";
  maxBets?: number;
  maxBetSize?: number;
  platforms?: ("polymarket" | "kalshi" | "manifold")[];
  dryRun?: boolean;
}

export interface AgentRunResult {
  marketsScanned: number;
  analysesRun: number;
  betsPlaced: number;
  totalWagered: number;
  decisions: AgentDecision[];
  errors: string[];
  durationMs: number;
}

export type AgentProgressEvent =
  | { type: "start"; total: number }
  | { type: "analyzing"; index: number; total: number; market: string; platform: string }
  | { type: "decision"; market: string; platform: string; recommendation: string; edge: number; confidence: string; baseRate: string; categoryEfficiency: string }
  | { type: "bet_placed"; market: string; platform: string; side: string; amount: number; betId?: string }
  | { type: "error"; market: string; message: string }
  | { type: "done"; result: AgentRunResult };

export async function runAgentLoop(
  markets: MarketData[],
  config: AgentRunConfig,
  onProgress?: (event: AgentProgressEvent) => void,
  onPlaceBet?: (market: MarketData, decision: AgentDecision, betSize: number) => Promise<void>
): Promise<AgentRunResult> {
  const startTime = Date.now();
  const {
    minEdge = 0.08,
    minConfidence = "medium",
    maxBets = 10,
    maxBetSize = 50,
    dryRun = false,
  } = config;

  const decisions: AgentDecision[] = [];
  const errors: string[] = [];
  let betsPlaced = 0;
  let totalWagered = 0;

  const confidenceRank = { low: 0, medium: 1, high: 2 };
  const minConfidenceRank = confidenceRank[minConfidence];

  const filteredMarkets = config.platforms
    ? markets.filter((m) => config.platforms!.includes(m.platform))
    : markets;

  // Sort by volume descending, cap at 8 to stay within rate limits
  const sortedMarkets = filteredMarkets.sort((a, b) => b.volume - a.volume).slice(0, 8);

  onProgress?.({ type: "start", total: sortedMarkets.length });

  for (let i = 0; i < sortedMarkets.length; i++) {
    const market = sortedMarkets[i];
    if (betsPlaced >= maxBets) break;

    onProgress?.({
      type: "analyzing",
      index: i + 1,
      total: sortedMarkets.length,
      market: market.title,
      platform: market.platform,
    });

    try {
      const decision = await analyzeMarket(market);
      decisions.push(decision);

      // Use category-aware edge threshold
      const effectiveMinEdge = Math.max(
        minEdge,
        MIN_EDGE_BY_EFFICIENCY[decision.categoryEfficiency]
      );

      const shouldBet =
        decision.recommendation !== "pass" &&
        Math.abs(decision.edge) >= effectiveMinEdge &&
        confidenceRank[decision.confidence] >= minConfidenceRank;

      onProgress?.({
        type: "decision",
        market: market.title,
        platform: market.platform,
        recommendation: decision.recommendation,
        edge: decision.edge,
        confidence: decision.confidence,
        baseRate: decision.baseRate,
        categoryEfficiency: decision.categoryEfficiency,
      });

      if (shouldBet && !dryRun && onPlaceBet) {
        const betSize = Math.min(maxBetSize, calculateBetSize(decision, maxBetSize));
        try {
          await onPlaceBet(market, decision, betSize);
          betsPlaced++;
          totalWagered += betSize;
        } catch (betErr: any) {
          const msg = `Bet failed for ${market.id}: ${betErr.message}`;
          errors.push(msg);
          onProgress?.({ type: "error", market: market.title, message: msg });
        }
      }

      // Pace requests to stay within token rate limits
      await new Promise((resolve) => setTimeout(resolve, 3000));
    } catch (err: any) {
      if (err?.status === 429) {
        const msg = `Rate limit hit after ${decisions.length} analyses. Try again in a minute.`;
        errors.push(msg);
        onProgress?.({ type: "error", market: market.title, message: msg });
        break;
      }
      const msg = err instanceof Error ? err.message : "Unknown error";
      errors.push(`Market ${market.id}: ${msg}`);
      onProgress?.({ type: "error", market: market.title, message: msg });
      console.error(`Error analyzing market ${market.id}:`, err);
    }
  }

  const result: AgentRunResult = {
    marketsScanned: filteredMarkets.length,
    analysesRun: decisions.length,
    betsPlaced,
    totalWagered,
    decisions,
    errors,
    durationMs: Date.now() - startTime,
  };
  onProgress?.({ type: "done", result });
  return result;
}

function computeKelly(decision: AgentDecision): number {
  const p = decision.recommendation === "buy_yes" ? decision.estimatedProb : 1 - decision.estimatedProb;
  const q = 1 - p;
  const marketP = decision.recommendation === "buy_yes" ? decision.marketProb : 1 - decision.marketProb;
  if (marketP <= 0 || marketP >= 1) return 0;
  const b = (1 / marketP) - 1; // net odds
  const kelly = (b * p - q) / b;
  return Math.max(0, kelly);
}

// Fractional Kelly at 25% with confidence multiplier
function calculateBetSize(decision: AgentDecision, maxBet: number): number {
  const kelly = decision.kellyFraction;
  const kellyFraction = kelly * 0.25; // 25% Kelly
  const confMultiplier = { low: 0.5, medium: 0.75, high: 1.0 }[decision.confidence];
  return Math.min(maxBet, Math.round(maxBet * kellyFraction * confMultiplier));
}
