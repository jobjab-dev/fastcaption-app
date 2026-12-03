import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/app/lib/auth-helpers";
import { createSupabaseAdmin } from "@/app/lib/supabase/admin";

const MAX_FILE_SIZE = 50 * 1024 * 1024;
const ALLOWED_EXTS = new Set([
  ".mp3",
  ".wav",
  ".m4a",
  ".flac",
  ".ogg",
  ".wma",
  ".aac",
  ".mp4",
  ".mkv",
  ".avi",
  ".mov",
  ".webm",
  ".flv",
  ".wmv",
  ".m4v",
  ".ts",
]);

/**
 * POST /api/upload
 * Issues a user-scoped presigned upload URL in `web-uploads/<user.id>/...`.
 */
export async function POST(request: NextRequest) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json().catch(() => null);
    const fileName = typeof body?.fileName === "string" ? body.fileName : "";
    const fileSize = Number(body?.fileSize);

    if (!fileName || !Number.isFinite(fileSize) || fileSize <= 0) {
      return NextResponse.json(
        { error: "fileName and valid fileSize are required" },
        { status: 400 }
      );
    }

    if (fileSize > MAX_FILE_SIZE) {
      return NextResponse.json({ error: "ไฟล์ใหญ่เกิน 50MB" }, { status: 400 });
    }

    const dotIdx = fileName.lastIndexOf(".");
    const ext = dotIdx >= 0 ? fileName.slice(dotIdx).toLowerCase() : "";
    if (!ALLOWED_EXTS.has(ext)) {
      return NextResponse.json(
        { error: `Unsupported file type: ${ext || "unknown"}` },
        { status: 400 }
      );
    }

    const supabase = createSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json({ error: "Storage not configured" }, { status: 500 });
    }

    const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80);
    const uniqueId = crypto.randomBytes(8).toString("hex");
    const storagePath = `web-uploads/${user.id}/${uniqueId}_${safeName}`;

    const { data, error } = await supabase.storage
      .from("audio-uploads")
      .createSignedUploadUrl(storagePath);

    if (error || !data) {
      console.error("[api/upload] Failed to create signed upload URL:", error);
      return NextResponse.json(
        { error: "Failed to create upload URL" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      uploadUrl: data.signedUrl,
      token: data.token,
      storagePath,
    });
  } catch (error) {
    console.error("[api/upload] Internal error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
