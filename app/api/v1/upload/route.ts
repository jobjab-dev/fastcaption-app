import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/app/lib/supabase/admin";
import { authenticateApiKey } from "@/app/lib/security";
import crypto from "crypto";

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
 * POST /api/v1/upload
 * Issues a presigned upload URL for API v1 clients (`api-uploads/<user.id>/...`).
 */
export async function POST(request: NextRequest) {
  try {
    const apiKey = await authenticateApiKey(request);
    if (!apiKey) {
      return NextResponse.json({ error: "Invalid or missing API Key" }, { status: 401 });
    }
    const user = apiKey.user;

    const body = await request.json().catch(() => null);
    if (!body) {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const fileName =
      typeof body.fileName === "string" && body.fileName.trim()
        ? body.fileName.trim()
        : "upload.mp3";
    const dotIdx = fileName.lastIndexOf(".");
    const ext = dotIdx >= 0 ? fileName.slice(dotIdx).toLowerCase() : "";
    if (!ALLOWED_EXTS.has(ext)) {
      return NextResponse.json(
        { error: `Unsupported file extension: ${ext || "none"}` },
        { status: 400 }
      );
    }

    const supabase = createSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json({ error: "Storage not configured" }, { status: 500 });
    }

    const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80);
    const uniqueId = crypto.randomBytes(8).toString("hex");
    const storagePath = `api-uploads/${user.id}/${uniqueId}_${safeName}`;

    const { data: uploadData, error: uploadError } = await supabase.storage
      .from("audio-uploads")
      .createSignedUploadUrl(storagePath);

    if (uploadError || !uploadData) {
      console.error("[api/v1/upload] Failed to create upload URL:", uploadError);
      return NextResponse.json({ error: "Failed to create upload URL" }, { status: 500 });
    }

    return NextResponse.json({
      uploadUrl: uploadData.signedUrl,
      uploadToken: uploadData.token,
      storagePath,
      expiresIn: 600,
    });
  } catch (error) {
    console.error("[api/v1/upload] Internal error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
