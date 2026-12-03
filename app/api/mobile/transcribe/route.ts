import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { prisma } from "@/app/lib/db";
import {
  addCredits,
  calculateCredits,
  deductCredits,
  getUserCredits,
} from "@/app/lib/credits";
import { estimateAudioDuration, runTranscription, runAlignment } from "@/app/lib/worker";
import { createSupabaseAdmin } from "@/app/lib/supabase/admin";
import { validateStoragePath } from "@/app/lib/security";

const MAX_FILE_SIZE = 50 * 1024 * 1024;

/**
 * Mobile transcription endpoint.
 * Requires a non-anonymous authenticated Supabase Bearer token and a
 * user-scoped storagePath (`mobile-uploads/<supabaseUid>/` or `web-uploads/<user.id>/`).
 */
export async function POST(request: NextRequest) {
  const authHeader = request.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return NextResponse.json({ error: "Missing Authorization header" }, { status: 401 });
  }

  const token = authHeader.slice(7).trim();
  const supabaseAuth = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );

  const {
    data: { user: supabaseUser },
    error: authError,
  } = await supabaseAuth.auth.getUser(token);

  if (authError || !supabaseUser) {
    return NextResponse.json({ error: "Invalid or expired token" }, { status: 401 });
  }

  // Prevent anonymous auth credit farming (CRIT-5)
  if (supabaseUser.is_anonymous || !supabaseUser.email) {
    return NextResponse.json(
      { error: "Authenticated account required" },
      { status: 401 }
    );
  }

  const supabase = createSupabaseAdmin();
  if (!supabase) {
    return NextResponse.json({ error: "Storage not configured" }, { status: 500 });
  }

  let validatedPath: string | null = null;
  let userId: string | null = null;
  let jobId: string | null = null;
  let creditsDeducted = 0;

  try {
    const body = await request.json();
    const {
      storagePath,
      fileName,
      fileType = "audio/mp4",
      language = "th",
      mode = "transcribe",
      scriptText = "",
      timestampMode = "chunk",
    } = body as {
      storagePath: string;
      fileName: string;
      fileType?: string;
      language?: string;
      mode?: string;
      scriptText?: string;
      timestampMode?: "chunk" | "word";
    };

    if (!storagePath || !fileName) {
      return NextResponse.json(
        { error: "Missing required fields: storagePath, fileName" },
        { status: 400 }
      );
    }

    if (mode === "align" && !scriptText.trim()) {
      return NextResponse.json(
        { error: "Script text is required for align mode" },
        { status: 400 }
      );
    }

    // Find or create user (verified email linking only)
    let user = await prisma.user.findUnique({
      where: { supabaseUserId: supabaseUser.id },
    });

    if (!user) {
      const emailVerified = Boolean(
        supabaseUser.email_confirmed_at || supabaseUser.confirmed_at
      );
      const existingByEmail = await prisma.user.findUnique({
        where: { email: supabaseUser.email },
      });

      if (existingByEmail) {
        if (!emailVerified) {
          return NextResponse.json(
            { error: "Email verification required" },
            { status: 403 }
          );
        }
        user = await prisma.user.update({
          where: { id: existingByEmail.id },
          data: { supabaseUserId: supabaseUser.id },
        });
      } else {
        user = await prisma.user.create({
          data: {
            supabaseUserId: supabaseUser.id,
            email: supabaseUser.email,
            name: supabaseUser.user_metadata?.full_name || "Mobile User",
            credits: 5000,
          },
        });
        await prisma.transaction.create({
          data: {
            userId: user.id,
            type: "signup_bonus",
            credits: 5000,
            description: "🎉 Mobile app — welcome credits!",
          },
        });
      }
    }
    userId = user.id;

    if (
      !validateStoragePath(storagePath, [
        `mobile-uploads/${supabaseUser.id}/`,
        `web-uploads/${user.id}/`,
      ])
    ) {
      return NextResponse.json({ error: "Forbidden storage path" }, { status: 403 });
    }
    validatedPath = storagePath;

    const { data: signedUrlData, error: signedUrlError } = await supabase.storage
      .from("audio-uploads")
      .createSignedUrl(validatedPath, 3600);

    if (signedUrlError || !signedUrlData?.signedUrl) {
      return NextResponse.json(
        { error: "Failed to create file access URL" },
        { status: 400 }
      );
    }

    const audioUrl = signedUrlData.signedUrl;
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
    const actualType = headResp.headers.get("content-type") || fileType || "audio/mp4";

    if (!Number.isFinite(actualSize) || actualSize <= 0) {
      return NextResponse.json({ error: "Uploaded file is empty" }, { status: 400 });
    }
    if (actualSize > MAX_FILE_SIZE) {
      return NextResponse.json({ error: "ไฟล์ใหญ่เกิน 50MB" }, { status: 400 });
    }

    const durationSec = estimateAudioDuration(actualSize, actualType);
    const creditsNeeded = calculateCredits(durationSec);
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
        source: "app",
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

      const outputPath = `${user.id}/${job.id}/result.json`;
      supabase.storage
        .from("subtitle-outputs")
        .upload(
          outputPath,
          new Blob([processResult.resultJson], { type: "application/json" }),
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
        result: JSON.parse(processResult.resultJson),
      });
    }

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
    console.error("[mobile/transcribe] Error:", error);
    if (userId && creditsDeducted > 0) {
      await addCredits(userId, creditsDeducted, "refund", "Refund: mobile server error").catch(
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
