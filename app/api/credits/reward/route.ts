import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/app/lib/auth-helpers";
import { prisma } from "@/app/lib/db";

const REWARD_CREDITS = 300;
const MAX_REWARDS_PER_DAY = 5;
const SIGNATURE_MAX_AGE_MS = 5 * 60 * 1000;

/** GET — Check remaining ad rewards for today */
export async function GET() {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const todayCount = await prisma.adRewardLog.count({
    where: {
      userId: user.id,
      createdAt: { gte: todayStart },
    },
  });

  return NextResponse.json({
    available: Boolean(process.env.AD_REWARD_SECRET),
    remaining: Math.max(0, MAX_REWARDS_PER_DAY - todayCount),
    used: todayCount,
    max: MAX_REWARDS_PER_DAY,
    creditsPerReward: REWARD_CREDITS,
  });
}

/**
 * POST — Credit user after server-verified rewarded ad completion.
 * Fails closed (503) unless AD_REWARD_SECRET is configured and a fresh HMAC
 * signature (`${user.id}:${eventId}:${timestamp}`) is verified.
 */
export async function POST(request: NextRequest) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const secret = process.env.AD_REWARD_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: "Rewarded ads are currently unavailable" },
      { status: 503 }
    );
  }

  const body = await request.json().catch(() => null);
  const eventId = typeof body?.eventId === "string" ? body.eventId.trim() : "";
  const timestamp = Number(body?.timestamp);
  const signature = typeof body?.signature === "string" ? body.signature.trim() : "";

  if (
    !eventId ||
    eventId.length > 128 ||
    !Number.isFinite(timestamp) ||
    !signature ||
    Math.abs(Date.now() - timestamp) > SIGNATURE_MAX_AGE_MS
  ) {
    return NextResponse.json({ error: "Invalid ad verification payload" }, { status: 400 });
  }

  const expectedHex = crypto
    .createHmac("sha256", secret)
    .update(`${user.id}:${eventId}:${timestamp}`)
    .digest("hex");

  const expectedBuf = Buffer.from(expectedHex, "utf8");
  const providedBuf = Buffer.from(signature.toLowerCase(), "utf8");
  if (
    expectedBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    return NextResponse.json({ error: "Invalid ad signature" }, { status: 403 });
  }

  try {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const outcome = await prisma.$transaction(
      async (tx) => {
        const todayCount = await tx.adRewardLog.count({
          where: {
            userId: user.id,
            createdAt: { gte: todayStart },
          },
        });

        if (todayCount >= MAX_REWARDS_PER_DAY) {
          return { ok: false as const, remaining: 0 };
        }

        await tx.transaction.create({
          data: {
            userId: user.id,
            type: "rewarded_ad",
            credits: REWARD_CREDITS,
            description: `🎬 Rewarded Ad — ${REWARD_CREDITS} credits`,
            stripeId: `ad_${eventId}`,
            gateway: "rewarded_ad",
            source: "app",
          },
        });

        await tx.user.update({
          where: { id: user.id },
          data: { credits: { increment: REWARD_CREDITS } },
        });

        await tx.adRewardLog.create({
          data: {
            userId: user.id,
            credits: REWARD_CREDITS,
          },
        });

        return { ok: true as const, remaining: MAX_REWARDS_PER_DAY - todayCount - 1 };
      },
      { isolationLevel: "Serializable" }
    );

    if (!outcome.ok) {
      return NextResponse.json(
        {
          error: "Daily ad reward limit reached",
          remaining: 0,
          max: MAX_REWARDS_PER_DAY,
        },
        { status: 429 }
      );
    }

    return NextResponse.json({
      success: true,
      creditsAdded: REWARD_CREDITS,
      remaining: outcome.remaining,
    });
  } catch (error: unknown) {
    const prismaErr = error as { code?: string };
    if (prismaErr.code === "P2002") {
      return NextResponse.json({ error: "Reward already claimed" }, { status: 409 });
    }
    console.error("[ad-reward] Error:", error);
    return NextResponse.json(
      { error: "Failed to process ad reward" },
      { status: 500 }
    );
  }
}
