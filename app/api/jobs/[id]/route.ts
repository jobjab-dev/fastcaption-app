import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/app/lib/auth-helpers";
import { prisma } from "@/app/lib/db";
import { safeContentDisposition } from "@/app/lib/security";
import { createSupabaseAdmin } from "@/app/lib/supabase/admin";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;

  const job = await prisma.job.findFirst({
    where: { id, userId: user.id },
  });

  if (!job) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  return NextResponse.json({
    id: job.id,
    status: job.status,
    fileName: job.fileName,
    durationSec: job.durationSec,
    creditsUsed: job.creditsUsed,
    language: job.language,
    errorMessage: job.errorMessage,
    createdAt: job.createdAt,
    completedAt: job.completedAt,
    hasResult: !!job.resultJson,
  });
}

// Download result — returns JSON content directly from DB
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;

  const job = await prisma.job.findFirst({
    where: { id, userId: user.id, status: "done" },
  });

  if (!job || !job.resultJson) {
    return NextResponse.json({ error: "Result not available" }, { status: 404 });
  }

  const baseName = job.fileName.replace(/\.[^.]+$/, "");

  return new NextResponse(job.resultJson, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": safeContentDisposition(baseName, "json"),
    },
  });
}

// Save edited caption segments back to the job (used by /editor Studio)
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const job = await prisma.job.findFirst({
    where: { id, userId: user.id, status: "done" },
  });

  if (!job) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  const body = await request.json().catch(() => null);
  const rawSegments = body?.segments;
  if (!Array.isArray(rawSegments) || rawSegments.length > 10000) {
    return NextResponse.json(
      { error: "segments must be an array of at most 10,000 items" },
      { status: 400 }
    );
  }

  const normalizedSegments = [];
  for (const item of rawSegments) {
    if (
      !item ||
      typeof item !== "object" ||
      typeof item.start !== "number" ||
      typeof item.end !== "number" ||
      !Number.isFinite(item.start) ||
      !Number.isFinite(item.end) ||
      typeof item.text !== "string"
    ) {
      return NextResponse.json({ error: "Invalid segment entry" }, { status: 400 });
    }
    const start = Math.max(0, item.start);
    const end = Math.max(start, item.end);
    const words = Array.isArray(item.words)
      ? item.words
          .filter(
            (w: unknown) =>
              w &&
              typeof w === "object" &&
              typeof (w as { word?: unknown }).word === "string" &&
              typeof (w as { start?: unknown }).start === "number" &&
              typeof (w as { end?: unknown }).end === "number"
          )
          .map((w: { word: string; start: number; end: number }) => ({
            word: w.word,
            start: w.start,
            end: w.end,
          }))
      : undefined;

    normalizedSegments.push({
      start,
      end,
      text: item.text.slice(0, 2000),
      ...(words ? { words } : {}),
    });
  }

  let existingParsed: Record<string, unknown> = {};
  if (job.resultJson) {
    try {
      existingParsed = JSON.parse(job.resultJson) as Record<string, unknown>;
    } catch {
      existingParsed = {};
    }
  }

  const updatedJson = JSON.stringify({
    ...existingParsed,
    segments: normalizedSegments,
  });

  await prisma.job.update({
    where: { id: job.id },
    data: { resultJson: updatedJson },
  });

  // Invalidate cached ASS variants in storage (fire-and-forget)
  const supabase = createSupabaseAdmin();
  if (supabase) {
    const modes = ["pause", "word", "smart"];
    const orients = ["portrait", "landscape"];
    const paths: string[] = [];
    for (const m of modes) {
      for (const o of orients) {
        paths.push(`${user.id}/${job.id}/output_${m}_${o}.ass`);
      }
    }
    supabase.storage.from("subtitle-outputs").remove(paths).catch(() => {});
  }

  return NextResponse.json({
    ok: true,
    segmentCount: normalizedSegments.length,
  });
}
