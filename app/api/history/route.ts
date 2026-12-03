import { NextResponse } from "next/server";
import { getAuthUser } from "@/app/lib/auth-helpers";
import { prisma } from "@/app/lib/db";

export async function GET() {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [jobs, transactions] = await Promise.all([
    prisma.job.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        fileName: true,
        fileSize: true,
        durationSec: true,
        creditsUsed: true,
        status: true,
        language: true,
        createdAt: true,
        completedAt: true,
      },
    }),
    prisma.transaction.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        type: true,
        credits: true,
        description: true,
        gateway: true,
        source: true,
        createdAt: true,
      },
    }),
  ]);

  return NextResponse.json({ jobs, transactions });
}
