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
  const limit = Math.min(Number(searchParams.get("limit") || "100"), 500);
  const sortBy = searchParams.get("sortBy") || "totalPnl";

  const validSortFields = ["totalPnl", "winRate", "balance", "totalBets"];
  const orderField = validSortFields.includes(sortBy) ? sortBy : "totalPnl";

  const users = await prisma.user.findMany({
    select: {
      id: true,
      name: true,
      email: true,
      image: true,
      username: true,
      balance: true,
      totalPnl: true,
      totalBets: true,
      winRate: true,
      createdAt: true,
    },
    orderBy: { [orderField]: "desc" },
    take: limit,
  });

  const ranked = users.map((u, i) => ({
    ...u,
    rank: i + 1,
    email: u.email.replace(/(.{2}).*(@.*)/, "$1***$2"), // partial email privacy
  }));

  return NextResponse.json({ users: ranked, total: ranked.length });
}
