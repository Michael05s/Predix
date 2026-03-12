// src/app/api/agent/run/route.ts
export const maxDuration = 300;

import { NextRequest, NextResponse } from "next/server";
import { fetchAllMarkets, placeBetManifold } from "@/lib/api/platforms";
import { runAgentLoop, type MarketData, type AgentDecision, type AgentProgressEvent } from "@/lib/agent/analyzer";
import { prisma } from "@/lib/db/client";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

async function upsertMarkets(markets: MarketData[]) {
  for (const m of markets) {
    const externalId = m.id.includes("_") ? m.id.substring(m.id.indexOf("_") + 1) : m.id;
    try {
      await prisma.market.upsert({
        where: { platform_externalId: { platform: m.platform, externalId } },
        update: { yesPrice: m.yesPrice, noPrice: 1 - m.yesPrice, volume: m.volume, liquidity: m.liquidity, lastUpdated: new Date() },
        create: {
          id: m.id, platform: m.platform, externalId, title: m.title,
          description: m.description, category: m.category,
          yesPrice: m.yesPrice, noPrice: 1 - m.yesPrice,
          volume: m.volume, liquidity: m.liquidity,
          closeDate: m.closeDate, sourceUrl: m.sourceUrl,
        },
      });
    } catch (e) {
      console.error(`Failed to upsert market ${m.id}:`, e);
    }
  }
}

export async function POST(req: NextRequest) {
  const cronSecret = req.headers.get("x-cron-secret");
  const isValidCron = cronSecret === process.env.AGENT_CRON_SECRET;

  let userId: string | null = null;

  if (!isValidCron) {
    const session = await getServerSession(authOptions);
    if (!session?.user?.email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const user = await prisma.user.findUnique({ where: { email: session.user.email } });
    userId = user?.id || null;
    if (!userId) return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => ({}));
  const dryRun = body.dryRun ?? !isValidCron;

  const encoder = new TextEncoder();
  const send = (controller: ReadableStreamDefaultController, event: AgentProgressEvent) => {
    controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
  };

  const stream = new ReadableStream({
    async start(controller) {
      try {
        const settings = userId
          ? await prisma.agentSettings.findUnique({ where: { userId } })
          : null;

        const config = {
          userId: userId || "system",
          minEdge: settings?.minEdge ?? 0.08,
          minConfidence: (settings?.minConfidence ?? "medium") as "low" | "medium" | "high",
          maxBets: settings?.maxDailyBets ?? 10,
          maxBetSize: settings?.maxBetSize ?? 50,
          platforms: settings?.platforms ? (settings.platforms.split(",") as any[]) : undefined,
          dryRun,
        };

        // Emit: fetching
        send(controller, { type: "analyzing", index: 0, total: 0, market: "Fetching markets...", platform: "" });

        const markets = await fetchAllMarkets({
          limit: 50, minVolume: 100, minDaysLeft: 1, maxDaysLeft: 45,
          platforms: config.platforms,
        });

        await upsertMarkets(markets);

        // Track which analyses had bets placed (analysisId → betAmount)
        const betsRecorded = new Map<string, number>();

        const result = await runAgentLoop(
          markets,
          config,
          (event) => { send(controller, event); },
          // onPlaceBet — called when agent wants to place a live bet
          async (market: MarketData, decision: AgentDecision, betSize: number) => {
            if (market.platform === "manifold") {
              const externalId = market.id.replace("manifold_", "");
              const side = decision.recommendation === "buy_yes" ? "YES" : "NO";
              const betResult = await placeBetManifold(externalId, side, betSize);
              send(controller, {
                type: "bet_placed",
                market: market.title,
                platform: "manifold",
                side,
                amount: betSize,
                betId: betResult.betId,
              });
              betsRecorded.set(decision.marketId, betSize);

              // Record position + transaction in DB
              if (userId) {
                const user = await prisma.user.findUnique({ where: { id: userId } });
                if (user && user.balance >= betSize) {
                  const price = side === "YES" ? market.yesPrice : 1 - market.yesPrice;
                  await prisma.$transaction([
                    prisma.position.create({
                      data: {
                        userId,
                        marketId: market.id,
                        side: side.toLowerCase(),
                        shares: betResult.shares ?? betSize / price,
                        avgPrice: price,
                        currentPrice: price,
                        currentValue: betSize,
                        pnl: 0,
                        pnlPct: 0,
                        status: "open",
                        isAgentBet: true,
                      },
                    }),
                    prisma.user.update({
                      where: { id: userId },
                      data: { balance: { decrement: betSize }, totalBets: { increment: 1 } },
                    }),
                    prisma.transaction.create({
                      data: {
                        userId,
                        type: "bet",
                        amount: -betSize,
                        balanceBefore: user.balance,
                        balanceAfter: user.balance - betSize,
                        marketId: market.id,
                        description: `Agent bet ${betSize} mana ${side} on "${market.title.slice(0, 60)}"`,
                      },
                    }),
                  ]);
                }
              }
            } else {
              // Kalshi / Polymarket not yet wired — skip silently
              send(controller, {
                type: "error",
                market: market.title,
                message: `Live betting on ${market.platform} not yet enabled`,
              });
            }
          }
        );

        // Persist analyses to DB
        for (const decision of result.decisions) {
          try {
            const betAmount = betsRecorded.get(decision.marketId);
            await prisma.agentAnalysis.create({
              data: {
                marketId: decision.marketId,
                estimatedProb: decision.estimatedProb,
                marketProb: decision.marketProb,
                edge: decision.edge,
                confidence: decision.confidence,
                rationale: decision.rationale,
                keyFactors: JSON.stringify(decision.keyFactors),
                recommendation: decision.recommendation,
                betPlaced: !!betAmount,
                betAmount: betAmount ?? null,
              },
            });
          } catch (e) {
            console.error("Failed to save analysis:", e);
          }
        }

        await prisma.agentRun.create({
          data: {
            marketsScanned: result.marketsScanned,
            analysesRun: result.analysesRun,
            betsPlaced: result.betsPlaced,
            errors: result.errors.length > 0 ? result.errors.join("\n") : null,
            durationMs: result.durationMs,
          },
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Agent run failed";
        send(controller, { type: "error", market: "", message: msg });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" },
  });
}

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const lastRun = await prisma.agentRun.findFirst({ orderBy: { createdAt: "desc" } });
  const recentAnalyses = await prisma.agentAnalysis.findMany({
    take: 20, orderBy: { createdAt: "desc" },
    include: { market: { select: { title: true, platform: true, category: true } } },
  });
  return NextResponse.json({ lastRun, recentAnalyses });
}
