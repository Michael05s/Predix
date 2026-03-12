import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db/client";
import { fetchAllMarkets } from "@/lib/api/platforms";
import type { Prisma } from "@prisma/client";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const platform = searchParams.get("platform");
  const search = searchParams.get("search");
  const limit = Math.min(Number(searchParams.get("limit") || "20"), 100);
  const offset = Number(searchParams.get("offset") || "0");
  const refresh = searchParams.get("refresh") === "true";

  // If refresh requested, fetch from external platforms and upsert
  if (refresh) {
    try {
      const platforms = platform
        ? ([platform] as ("polymarket" | "kalshi" | "manifold")[])
        : undefined;

      const markets = await fetchAllMarkets({ limit: 100, minVolume: 1000, platforms });

      for (const m of markets) {
        await prisma.market.upsert({
          where: { platform_externalId: { platform: m.platform, externalId: m.id.includes("_") ? m.id.substring(m.id.indexOf("_") + 1) : m.id } },
          update: {
            yesPrice: m.yesPrice,
            noPrice: 1 - m.yesPrice,
            volume: m.volume,
            liquidity: m.liquidity,
            lastUpdated: new Date(),
          },
          create: {
            id: m.id,
            platform: m.platform,
            externalId: m.id.includes("_") ? m.id.substring(m.id.indexOf("_") + 1) : m.id,
            title: m.title,
            description: m.description,
            category: m.category,
            yesPrice: m.yesPrice,
            noPrice: 1 - m.yesPrice,
            volume: m.volume,
            liquidity: m.liquidity,
            closeDate: m.closeDate,
            sourceUrl: m.sourceUrl,
            lastUpdated: new Date(),
          },
        });
      }
    } catch (err) {
      console.error("Error refreshing markets:", err);
      // Fall through to serve from DB even if refresh failed
    }
  }

  // Build query
  const where: Prisma.MarketWhereInput = { resolved: false };
  if (platform) where.platform = platform;
  if (search) {
    where.title = { contains: search, mode: "insensitive" };
  }

  const [markets, total] = await Promise.all([
    prisma.market.findMany({
      where,
      orderBy: { volume: "desc" },
      skip: offset,
      take: limit,
      select: {
        id: true,
        platform: true,
        title: true,
        description: true,
        category: true,
        yesPrice: true,
        noPrice: true,
        volume: true,
        liquidity: true,
        closeDate: true,
        sourceUrl: true,
        lastUpdated: true,
      },
    }),
    prisma.market.count({ where }),
  ]);

  return NextResponse.json({ markets, total, limit, offset });
}
