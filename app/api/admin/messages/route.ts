import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/app/lib/admin-guard";
import { prisma } from "@/app/lib/db";

const ALLOWED_STATUSES = new Set(["open", "resolved"]);

export async function GET(req: NextRequest) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const statusParam = req.nextUrl.searchParams.get("status")?.trim().toLowerCase() || "all";
  const where =
    statusParam === "open" || statusParam === "resolved"
      ? { status: statusParam }
      : {};

  const [messages, openCount] = await Promise.all([
    prisma.supportMessage.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true,
        userId: true,
        name: true,
        email: true,
        topic: true,
        jobId: true,
        message: true,
        status: true,
        createdAt: true,
      },
    }),
    prisma.supportMessage.count({ where: { status: "open" } }),
  ]);

  return NextResponse.json({ messages, openCount });
}

export async function PATCH(req: NextRequest) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const id = typeof body.id === "string" ? body.id.trim() : "";
  const status = typeof body.status === "string" ? body.status.trim().toLowerCase() : "";

  if (!id || !ALLOWED_STATUSES.has(status)) {
    return NextResponse.json(
      { error: "Valid id and status ('open' or 'resolved') are required." },
      { status: 400 }
    );
  }

  try {
    const updated = await prisma.supportMessage.update({
      where: { id },
      data: { status },
      select: {
        id: true,
        status: true,
      },
    });

    return NextResponse.json({ ok: true, message: updated });
  } catch {
    return NextResponse.json({ error: "Message not found." }, { status: 404 });
  }
}
