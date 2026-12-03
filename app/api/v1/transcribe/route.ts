import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/app/lib/db";
import {
  addCredits,
  calculateCredits,
  deductCredits,
  getUserCredits,
} from "@/app/lib/credits";
import { estimateAudioDuration, runTranscription, runAlignment } from "@/app/lib/worker";
import { createSupabaseAdmin } from "@/app/lib/supabase/admin";
import { authenticateApiKey } from "@/app/lib/security";

const MAX_FILE_SIZE = 50 * 1024 * 1024;

export async function POST(request: NextRequest) {
  let uploadedStoragePath: string | null = null;
  let userId: string | null = null;
  let jobId: string | null = null;
  let creditsDeducted = 0;

  try {
    const apiKey = await authenticateApiKey(request);
    if (!apiKey) {
      return NextResponse.json({ error: "Invalid or missing API Key" }, { status: 401 });
    }
    const user = apiKey.user;
    userId = user.id;

    const formData = await request.formData().catch(() => null);
    if (!formData) {
      return NextResponse.json({ error: "Invalid form data" }, { status: 400 });
    }

    const audioFile = formData.get("audio") as File | null;
    const mode = (formData.get("mode") as string) || "transcribe";
    const scriptText = (formData.get("scriptText") as string) || "";
    const language = (formData.get("language") as string) || "th";
    const timestampMode = (formData.get("timestampMode") as "chunk" | "word") || "chunk";

    if (!audioFile) {
      return NextResponse.json(
        { error: "Missing 'audio' file in form data" },
        { status: 400 }
      );
    }

    if (mode === "align" && !scriptText.trim()) {
      return NextResponse.json(
        { error: "scriptText is required for align mode" },
        { status: 400 }
      );
    }

    const fileSize = audioFile.size;
    const fileType = audioFile.type || "audio/mpeg";
    const fileName = audioFile.name || "api_upload.mp3";

    if (fileSize <= 0 || fileSize > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: "File size must be between 1 byte and 50MB" },
        { status: 400 }
      );
    }

    const durationSec = estimateAudioDuration(fileSize, fileType);
    const creditsNeeded = calculateCredits(durationSec);
    const balance = await getUserCredits(user.id);

    if (balance < creditsNeeded) {
      return NextResponse.json(
        { error: "Insufficient credits", creditsNeeded, balance },
        { status: 402 }
      );
    }

    const supabase = createSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json({ error: "Storage not configured" }, { status: 500 });
    }

    const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80);
    const storagePath = `api/${user.id}/${Date.now()}_${safeName}`;

    const arrayBuffer = await audioFile.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const { error: uploadError } = await supabase.storage
      .from("audio-uploads")
      .upload(storagePath, buffer, {
        contentType: fileType,
        upsert: false,
      });

    if (uploadError) {
      console.error("[api/v1/transcribe] Upload error:", uploadError);
      return NextResponse.json({ error: "Failed to upload audio file" }, { status: 500 });
    }
    uploadedStoragePath = storagePath;

    const { data: signedUrlData, error: signedUrlError } = await supabase.storage
      .from("audio-uploads")
      .createSignedUrl(storagePath, 3600);

    if (signedUrlError || !signedUrlData?.signedUrl) {
      return NextResponse.json({ error: "Failed to create file access URL" }, { status: 500 });
    }

    const job = await prisma.job.create({
      data: {
        userId: user.id,
        fileName,
        fileSize,
        durationSec,
        creditsUsed: creditsNeeded,
        language,
        status: "processing",
        storagePath,
        source: "api",
      },
    });
    jobId = job.id;

    const deducted = await deductCredits(user.id, creditsNeeded, job.id, fileName);
    if (!deducted) {
      await prisma.job.update({
        where: { id: job.id },
        data: { status: "failed", errorMessage: "Insufficient credits" },
      });
      return NextResponse.json(
        { error: "Insufficient credits", creditsNeeded, balance },
        { status: 402 }
      );
    }
    creditsDeducted = creditsNeeded;

    const audioUrl = signedUrlData.signedUrl;
    const processResult =
      mode === "align"
        ? await runAlignment(audioUrl, scriptText, {
            language,
            timestampMode,
            durationHint: durationSec,
            abortSignal: request.signal,
          })
        : await runTranscription(audioUrl, {
            language,
            timestampMode,
            durationHint: durationSec,
            abortSignal: request.signal,
          });

    if (processResult.success && processResult.resultJson) {
      await prisma.job.update({
        where: { id: job.id },
        data: {
          status: "done",
          resultJson: processResult.resultJson,
          completedAt: new Date(),
        },
      });

      const balanceAfter = await getUserCredits(user.id);
      return NextResponse.json({
        success: true,
        jobId: job.id,
        creditsUsed: creditsNeeded,
        balanceAfter,
        result: JSON.parse(processResult.resultJson),
      });
    }

    await addCredits(
      user.id,
      creditsNeeded,
      "refund",
      `Refund API: ${fileName} (failed)`
    );
    creditsDeducted = 0;

    await prisma.job.update({
      where: { id: job.id },
      data: {
        status: "failed",
        errorMessage: processResult.error || "Unknown error",
        completedAt: new Date(),
      },
    });

    return NextResponse.json(
      { error: processResult.error || "Transcription failed", jobId: job.id },
      { status: 500 }
    );
  } catch (error) {
    console.error("[api/v1/transcribe] Internal error:", error);
    if (userId && creditsDeducted > 0) {
      await addCredits(userId, creditsDeducted, "refund", "Refund API: server error").catch(
        () => {}
      );
    }
    if (jobId) {
      await prisma.job
        .update({
          where: { id: jobId },
          data: {
            status: "failed",
            errorMessage: "Internal server error",
            completedAt: new Date(),
          },
        })
        .catch(() => {});
    }
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  } finally {
    if (uploadedStoragePath) {
      const supabase = createSupabaseAdmin();
      await supabase?.storage
        .from("audio-uploads")
        .remove([uploadedStoragePath])
        .catch(() => {});
    }
  }
}
