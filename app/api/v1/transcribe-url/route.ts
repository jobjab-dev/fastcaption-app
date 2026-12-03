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
import {
  authenticateApiKey,
  validatePublicAudioUrl,
  validateStoragePath,
} from "@/app/lib/security";

export const maxDuration = 60;

const MAX_FILE_SIZE = 50 * 1024 * 1024;

export async function POST(request: NextRequest) {
  let validatedStoragePath: string | null = null;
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

    const body = await request.json().catch(() => null);
    if (!body) {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const {
      storagePath,
      audioUrl: rawAudioUrl,
      fileName = "api_upload.mp3",
      language = "th",
      mode = "transcribe",
      scriptText = "",
      timestampMode = "chunk",
    } = body as {
      storagePath?: string;
      audioUrl?: string;
      fileName?: string;
      language?: string;
      mode?: string;
      scriptText?: string;
      timestampMode?: "chunk" | "word";
    };

    if (!storagePath && !rawAudioUrl) {
      return NextResponse.json(
        { error: "Either 'storagePath' or 'audioUrl' is required" },
        { status: 400 }
      );
    }

    if (mode === "align" && !scriptText.trim()) {
      return NextResponse.json(
        { error: "scriptText is required for align mode" },
        { status: 400 }
      );
    }

    let audioUrl = "";
    if (storagePath) {
      if (!validateStoragePath(storagePath, [`api-uploads/${user.id}/`])) {
        return NextResponse.json({ error: "Forbidden storagePath" }, { status: 403 });
      }
      validatedStoragePath = storagePath;

      const supabase = createSupabaseAdmin();
      if (!supabase) {
        return NextResponse.json({ error: "Storage not configured" }, { status: 500 });
      }

      const { data: signedUrlData, error: signedUrlError } = await supabase.storage
        .from("audio-uploads")
        .createSignedUrl(storagePath, 3600);

      if (signedUrlError || !signedUrlData?.signedUrl) {
        return NextResponse.json(
          { error: "Failed to access uploaded file. Did you upload it first?" },
          { status: 400 }
        );
      }
      audioUrl = signedUrlData.signedUrl;
    } else if (rawAudioUrl) {
      try {
        const safeUrl = await validatePublicAudioUrl(rawAudioUrl);
        audioUrl = safeUrl.toString();
      } catch (urlErr) {
        return NextResponse.json(
          { error: urlErr instanceof Error ? urlErr.message : "Invalid audioUrl" },
          { status: 400 }
        );
      }
    }

    // Measure duration server-side via HEAD (ignore client durationHint)
    let durationSec = 300;
    let detectedSize = 0;
    try {
      const headResp = await fetch(audioUrl, {
        method: "HEAD",
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      });
      if (!headResp.ok && storagePath) {
        return NextResponse.json(
          { error: "Uploaded file not found in storage" },
          { status: 400 }
        );
      }
      const contentLength = parseInt(headResp.headers.get("content-length") || "0", 10);
      const contentType = headResp.headers.get("content-type") || "audio/mpeg";
      if (contentLength > MAX_FILE_SIZE) {
        return NextResponse.json(
          { error: "File exceeds 50MB limit" },
          { status: 400 }
        );
      }
      if (contentLength > 0) {
        detectedSize = contentLength;
        durationSec = Math.max(60, estimateAudioDuration(contentLength, contentType));
      }
    } catch {
      if (storagePath) {
        return NextResponse.json(
          { error: "Unable to inspect uploaded file" },
          { status: 400 }
        );
      }
      durationSec = 300;
    }

    const creditsNeeded = calculateCredits(durationSec);
    const balance = await getUserCredits(user.id);
    if (balance < creditsNeeded) {
      return NextResponse.json(
        { error: "Insufficient credits", creditsNeeded, balance },
        { status: 402 }
      );
    }

    const job = await prisma.job.create({
      data: {
        userId: user.id,
        fileName,
        fileSize: detectedSize,
        durationSec,
        creditsUsed: creditsNeeded,
        language,
        status: "processing",
        storagePath: validatedStoragePath,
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
      {
        error: processResult.error || "Transcription failed",
        jobId: job.id,
      },
      { status: 500 }
    );
  } catch (error) {
    console.error("[api/v1/transcribe-url] Internal error:", error);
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
    if (validatedStoragePath) {
      const supabase = createSupabaseAdmin();
      await supabase?.storage
        .from("audio-uploads")
        .remove([validatedStoragePath])
        .catch(() => {});
    }
  }
}
