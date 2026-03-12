import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db/client";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({ where: { email: session.user.email } });
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const settings = await prisma.agentSettings.findUnique({ where: { userId: user.id } });
  return NextResponse.json({ settings });
}

export async function PUT(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({ where: { email: session.user.email } });
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const body = await req.json();

  const settings = await prisma.agentSettings.upsert({
    where: { userId: user.id },
    update: {
      enabled: body.enabled ?? false,
      minEdge: body.minEdge ?? 0.08,
      minConfidence: body.minConfidence ?? "medium",
      maxBetSize: body.maxBetSize ?? 50,
      maxDailyBets: body.maxDailyBets ?? 10,
      platforms: body.platforms ?? "polymarket,kalshi,manifold",
      categories: body.categories ?? "all",
    },
    create: {
      userId: user.id,
      enabled: body.enabled ?? false,
      minEdge: body.minEdge ?? 0.08,
      minConfidence: body.minConfidence ?? "medium",
      maxBetSize: body.maxBetSize ?? 50,
      maxDailyBets: body.maxDailyBets ?? 10,
      platforms: body.platforms ?? "polymarket,kalshi,manifold",
      categories: body.categories ?? "all",
    },
  });

  return NextResponse.json({ settings });
}
