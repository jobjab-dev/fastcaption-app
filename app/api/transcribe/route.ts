import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/app/lib/auth-helpers";
import { prisma } from "@/app/lib/db";
import {
  addCredits,
  calculateCredits,
  deductCredits,
  getUserCredits,
} from "@/app/lib/credits";
import { estimateAudioDuration, runTranscription, runAlignment } from "@/app/lib/worker";
import { getAsrModel, isAsrModelConfigured, type AsrModelId } from "@/app/lib/asr-models";
import { createSupabaseAdmin } from "@/app/lib/supabase/admin";
import { validateStoragePath } from "@/app/lib/security";

const MAX_FILE_SIZE = 50 * 1024 * 1024;

export async function POST(request: NextRequest) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ error: "Storage not configured" }, { status: 500 });
  }

  let validatedPath: string | null = null;
  let jobId: string | null = null;
  let creditsDeducted = 0;

  try {
    const body = await request.json();
    const {
      storagePath,
      fileName,
      fileType = "audio/mpeg",
      language = "th",
      mode = "transcribe",
      scriptText = "",
      timestampMode = "chunk",
      model = "whisper-replicate",
      aiProofread = false,
      clientDurationSec,
    } = body as {
      storagePath: string;
      fileName: string;
      fileType?: string;
      language?: string;
      mode?: string;
      scriptText?: string;
      timestampMode?: "chunk" | "word";
      model?: AsrModelId;
      aiProofread?: boolean;
      clientDurationSec?: number;
    };

    if (!storagePath || !fileName) {
      return NextResponse.json(
        { error: "Missing required fields: storagePath, fileName" },
        { status: 400 }
      );
    }

    if (!validateStoragePath(storagePath, [`web-uploads/${user.id}/`])) {
      return NextResponse.json({ error: "Forbidden storage path" }, { status: 403 });
    }
    validatedPath = storagePath;

    const modelConfig = getAsrModel(model);
    if (!isAsrModelConfigured(modelConfig.id)) {
      return NextResponse.json(
        {
          error: `${modelConfig.name} (${modelConfig.provider}) is not configured yet. Missing ${modelConfig.envKey}.`,
        },
        { status: 400 }
      );
    }

    if (mode === "align" && !scriptText.trim()) {
      return NextResponse.json(
        { error: "Script text is required for align mode" },
        { status: 400 }
      );
    }

    const { data: signedUrlData, error: signedUrlError } = await supabase.storage
      .from("audio-uploads")
      .createSignedUrl(validatedPath, 3600);

    if (signedUrlError || !signedUrlData?.signedUrl) {
      return NextResponse.json(
        { error: "Uploaded file not found or inaccessible" },
        { status: 400 }
      );
    }

    const audioUrl = signedUrlData.signedUrl;

    // Measure actual object size from Supabase Storage (never trust client fileSize)
    const headResp = await fetch(audioUrl, {
      method: "HEAD",
      signal: AbortSignal.timeout(10000),
    });
    if (!headResp.ok) {
      return NextResponse.json(
        { error: "Failed to inspect uploaded audio" },
        { status: 400 }
      );
    }

    const actualSize = parseInt(headResp.headers.get("content-length") || "0", 10);
    const actualType = headResp.headers.get("content-type") || fileType || "audio/mpeg";

    if (!Number.isFinite(actualSize) || actualSize <= 0) {
      return NextResponse.json(
        { error: "Uploaded file is empty or unreadable" },
        { status: 400 }
      );
    }

    const maxModelBytes = Math.min(MAX_FILE_SIZE, modelConfig.maxFileSizeMb * 1024 * 1024);
    if (actualSize > maxModelBytes) {
      return NextResponse.json(
        { error: `Audio exceeds ${modelConfig.maxFileSizeMb}MB limit for ${modelConfig.name}` },
        { status: 400 }
      );
    }

    const estimatedSec = estimateAudioDuration(actualSize, actualType);
    const minReasonableSec = actualSize / 48000;
    const maxReasonableSec = actualSize / 2000;
    const durationSec =
      typeof clientDurationSec === "number" &&
      Number.isFinite(clientDurationSec) &&
      clientDurationSec > 0 &&
      clientDurationSec >= minReasonableSec &&
      clientDurationSec <= maxReasonableSec
        ? clientDurationSec
        : estimatedSec;

    const creditsNeeded = calculateCredits(durationSec, modelConfig.creditMultiplier);
    const balance = await getUserCredits(user.id);

    if (balance < creditsNeeded) {
      return NextResponse.json(
        {
          error: "Insufficient credits",
          creditsNeeded,
          balance,
          durationSec: Math.round(durationSec),
        },
        { status: 402 }
      );
    }

    const job = await prisma.job.create({
      data: {
        userId: user.id,
        fileName,
        fileSize: actualSize,
        durationSec,
        creditsUsed: creditsNeeded,
        language,
        status: "processing",
        storagePath: validatedPath,
        source: "web",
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

    const processResult =
      mode === "align"
        ? await runAlignment(audioUrl, scriptText, {
            language,
            timestampMode,
            durationHint: durationSec,
            abortSignal: request.signal,
            model: modelConfig.id,
            aiProofread: Boolean(aiProofread),
          })
        : await runTranscription(audioUrl, {
            language,
            timestampMode,
            durationHint: durationSec,
            abortSignal: request.signal,
            model: modelConfig.id,
            aiProofread: Boolean(aiProofread),
          });

    if (processResult.success && processResult.resultJson) {
      const finalResultJson = processResult.resultJson;

      await prisma.job.update({
        where: { id: job.id },
        data: {
          status: "done",
          resultJson: finalResultJson,
          completedAt: new Date(),
        },
      });

      const outputPath = `${user.id}/${job.id}/result.json`;
      supabase.storage
        .from("subtitle-outputs")
        .upload(
          outputPath,
          new Blob([finalResultJson], { type: "application/json" }),
          { contentType: "application/json", upsert: true }
        )
        .catch(() => {});

      const balanceAfter = await getUserCredits(user.id);
      return NextResponse.json({
        jobId: job.id,
        status: "done",
        creditsUsed: creditsNeeded,
        durationSec: Math.round(durationSec),
        balanceAfter,
      });
    }

    // Refund credits on worker failure
    await addCredits(user.id, creditsNeeded, "refund", `Refund: ${fileName} (failed)`);
    creditsDeducted = 0;

    await prisma.job.update({
      where: { id: job.id },
      data: {
        status: "failed",
        errorMessage: processResult.error || "Unknown error",
        completedAt: new Date(),
      },
    });

    const balanceAfter = await getUserCredits(user.id);
    return NextResponse.json({
      jobId: job.id,
      status: "failed",
      creditsUsed: 0,
      durationSec: Math.round(durationSec),
      balanceAfter,
      error: processResult.error || "Transcription failed",
    });
  } catch (error) {
    console.error("Transcription error:", error);
    if (creditsDeducted > 0) {
      await addCredits(user.id, creditsDeducted, "refund", "Refund: unexpected server error").catch(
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
    if (validatedPath) {
      await supabase.storage.from("audio-uploads").remove([validatedPath]).catch(() => {});
    }
  }
}
