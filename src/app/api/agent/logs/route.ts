import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db/client";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const limit = Math.min(Number(searchParams.get("limit") || "50"), 200);
  const recommendation = searchParams.get("recommendation");

  const where: any = {};
  if (recommendation) where.recommendation = recommendation;

  const [analyses, lastRun] = await Promise.all([
    prisma.agentAnalysis.findMany({
      where,
      take: limit,
      orderBy: { createdAt: "desc" },
      include: {
        market: {
          select: { title: true, platform: true, category: true },
        },
      },
    }),
    prisma.agentRun.findFirst({ orderBy: { createdAt: "desc" } }),
  ]);

  return NextResponse.json({ analyses, lastRun });
}
