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

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status") || undefined;

  const positions = await prisma.position.findMany({
    where: { userId: user.id, ...(status ? { status } : {}) },
    include: {
      market: {
        select: { title: true, platform: true, category: true, yesPrice: true, closeDate: true },
      },
    },
    orderBy: { openedAt: "desc" },
  });

  return NextResponse.json({ positions });
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({ where: { email: session.user.email } });
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

  const body = await req.json();
  const { marketId, side, amount } = body;

  if (!marketId || !side || !amount || amount <= 0) {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const market = await prisma.market.findUnique({ where: { id: marketId } });
  if (!market) return NextResponse.json({ error: "Market not found" }, { status: 404 });

  const price = side === "yes" || side === "YES" ? market.yesPrice : market.noPrice;

  if (user.balance < amount) {
    return NextResponse.json({ error: "Insufficient balance" }, { status: 400 });
  }

  const shares = amount / price;
  const newBalance = user.balance - amount;

  const [position] = await prisma.$transaction([
    prisma.position.create({
      data: {
        userId: user.id,
        marketId,
        side: side.toLowerCase(),
        shares,
        avgPrice: price,
        currentPrice: price,
        currentValue: amount,
        pnl: 0,
        pnlPct: 0,
        status: "open",
      },
    }),
    prisma.user.update({
      where: { id: user.id },
      data: { balance: newBalance, totalBets: { increment: 1 } },
    }),
    prisma.transaction.create({
      data: {
        userId: user.id,
        type: "bet",
        amount: -amount,
        balanceBefore: user.balance,
        balanceAfter: newBalance,
        marketId,
        description: `Bought ${shares.toFixed(2)} ${side.toUpperCase()} shares @ ${(price * 100).toFixed(1)}¢`,
      },
    }),
  ]);

  return NextResponse.json({ position }, { status: 201 });
}
