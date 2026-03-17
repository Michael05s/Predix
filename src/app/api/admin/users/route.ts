import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db/client";
import { isAdmin } from "@/lib/admin";
import { NextRequest, NextResponse } from "next/server";

function adminOnly() {
  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}

// GET /api/admin/users — list all users
export async function GET() {
  const session = await getServerSession(authOptions);
  if (!isAdmin(session?.user?.email)) return adminOnly();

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
      _count: { select: { positions: true, transactions: true } },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ users });
}

// DELETE /api/admin/users — delete a user by id
export async function DELETE(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!isAdmin(session?.user?.email)) return adminOnly();

  const { userId } = await req.json().catch(() => ({}));
  if (!userId) return NextResponse.json({ error: "userId required" }, { status: 400 });

  // Prevent deleting yourself
  const self = await prisma.user.findUnique({ where: { email: session!.user!.email! } });
  if (self?.id === userId) {
    return NextResponse.json({ error: "Cannot delete your own account" }, { status: 400 });
  }

  // Delete in correct order to respect FK constraints
  await prisma.agentSettings.deleteMany({ where: { userId } });
  await prisma.position.deleteMany({ where: { userId } });
  await prisma.transaction.deleteMany({ where: { userId } });
  await prisma.session.deleteMany({ where: { userId } });
  await prisma.account.deleteMany({ where: { userId } });
  await prisma.user.delete({ where: { id: userId } });

  return NextResponse.json({ success: true });
}
