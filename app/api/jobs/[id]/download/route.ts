import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/app/lib/auth-helpers";
import { prisma } from "@/app/lib/db";
import { createSupabaseAdmin } from "@/app/lib/supabase/admin";
import { generateAssContent } from "@/app/lib/ass-generator";
import { safeContentDisposition } from "@/app/lib/security";

const VALID_TYPES = new Set(["json", "srt", "txt", "ass"]);
const VALID_MODES = new Set(["word", "pause", "smart"]);
const VALID_ORIENTATIONS = new Set(["portrait", "landscape"]);

function formatSrtTimestamp(sec: number): string {
  const totalMs = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(totalMs / 3600000);
  const m = Math.floor((totalMs % 3600000) / 60000);
  const s = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

/**
 * GET /api/jobs/[id]/download?type=json|srt|txt|ass&mode=pause&orientation=portrait
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id: jobId } = await params;
  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type") || "json";
  const mode = searchParams.get("mode") || "pause";
  const orientation = searchParams.get("orientation") || "portrait";

  if (!VALID_TYPES.has(type)) {
    return NextResponse.json({ error: "Invalid download type" }, { status: 400 });
  }
  if (!VALID_MODES.has(mode)) {
    return NextResponse.json({ error: "Invalid subtitle mode" }, { status: 400 });
  }
  if (!VALID_ORIENTATIONS.has(orientation)) {
    return NextResponse.json({ error: "Invalid orientation" }, { status: 400 });
  }

  const job = await prisma.job.findFirst({
    where: { id: jobId, userId: user.id },
  });
  if (!job) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }
  if (job.status !== "done" || !job.resultJson) {
    return NextResponse.json({ error: "Job not completed" }, { status: 400 });
  }

  const resultData =
    typeof job.resultJson === "string"
      ? JSON.parse(job.resultJson)
      : job.resultJson;

  const baseName = job.fileName?.replace(/\.[^.]+$/, "") || "result";

  if (type === "json") {
    const content = JSON.stringify(resultData, null, 2);
    return new Response(content, {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": safeContentDisposition(baseName, "json"),
      },
    });
  }

  if (type === "srt") {
    const segments = resultData.segments || [];
    const srt = segments
      .map(
        (seg: { start: number; end: number; text: string }, i: number) =>
          `${i + 1}\n${formatSrtTimestamp(seg.start)} --> ${formatSrtTimestamp(seg.end)}\n${seg.text}\n`
      )
      .join("\n");
    return new Response(srt, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": safeContentDisposition(baseName, "srt"),
      },
    });
  }

  if (type === "txt") {
    const segments = resultData.segments || [];
    const txt = segments.map((seg: { text: string }) => seg.text).join("\n");
    return new Response(txt, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": safeContentDisposition(baseName, "txt"),
      },
    });
  }

  // type === "ass": fixed storage cache key (no user-controlled filename in path)
  const supabase = createSupabaseAdmin();
  const assStoragePath = `${user.id}/${jobId}/output_${mode}_${orientation}.ass`;
  const downloadBase = `${baseName}_${mode}_${orientation}`;

  if (supabase) {
    const { data: cachedFile } = await supabase.storage
      .from("subtitle-outputs")
      .download(assStoragePath);

    if (cachedFile) {
      const content = await cachedFile.text();
      return new Response(content, {
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Content-Disposition": safeContentDisposition(downloadBase, "ass"),
        },
      });
    }
  }

  const lang = job.language || "th";
  const { content } = await generateAssContent(resultData, {
    mode: mode as "word" | "pause" | "smart",
    orientation: orientation as "portrait" | "landscape",
    lang,
  });

  if (supabase) {
    supabase.storage
      .from("subtitle-outputs")
      .upload(assStoragePath, new Blob([content], { type: "text/plain" }), {
        contentType: "text/plain; charset=utf-8",
        upsert: true,
      })
      .catch(() => {});
  }

  return new Response(content, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Content-Disposition": safeContentDisposition(downloadBase, "ass"),
    },
  });
}
