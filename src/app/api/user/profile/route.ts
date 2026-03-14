import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/db/client";
import { NextRequest, NextResponse } from "next/server";

export async function PUT(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const { name, image, username } = body;

  // Validate
  if (name !== undefined && (typeof name !== "string" || name.trim().length === 0)) {
    return NextResponse.json({ error: "Name cannot be empty" }, { status: 400 });
  }
  if (username !== undefined && username !== "" && !/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
    return NextResponse.json({ error: "Username must be 3-20 chars, letters/numbers/underscores only" }, { status: 400 });
  }
  if (image !== undefined && image !== "" && !/^https?:\/\/.+/.test(image)) {
    return NextResponse.json({ error: "Image must be a valid URL" }, { status: 400 });
  }

  // Check username uniqueness
  if (username) {
    const existing = await prisma.user.findUnique({ where: { username } });
    if (existing && existing.email !== session.user.email) {
      return NextResponse.json({ error: "Username already taken" }, { status: 409 });
    }
  }

  const updated = await prisma.user.update({
    where: { email: session.user.email },
    data: {
      ...(name !== undefined ? { name: name.trim() } : {}),
      ...(image !== undefined ? { image: image || null } : {}),
      ...(username !== undefined ? { username: username || null } : {}),
    },
    select: { id: true, name: true, image: true, username: true, email: true },
  });

  return NextResponse.json({ user: updated });
}

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { email: session.user.email },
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
  });

  return NextResponse.json({ user });
}
