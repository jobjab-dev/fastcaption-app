import { prisma } from "./db";

// 1000 credits = 5 minutes = 300 seconds
const CREDITS_PER_300_SEC = 1000;
export const UNLIMITED_CREDITS_BALANCE = 999_999_999;

/** Calculate credits needed for a given audio duration in seconds and model multiplier */
export function calculateCredits(durationSeconds: number, multiplier = 1): number {
  const effectiveMultiplier = Number.isFinite(multiplier) ? Math.max(0.1, multiplier) : 1;
  return Math.ceil((Math.max(0, durationSeconds) * CREDITS_PER_300_SEC * effectiveMultiplier) / 300);
}

/** Format credits as readable minutes */
export function creditsToMinutes(credits: number): string {
  const minutes = (credits * 300) / (CREDITS_PER_300_SEC * 60);
  if (minutes < 1) return `${Math.round(minutes * 60)} วินาที`;
  return `${minutes.toFixed(1)} นาที`;
}

/** Check if user has enough credits, returns balance */
export async function getUserCredits(userId: string): Promise<number> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { credits: true, unlimitedCredits: true },
  });
  if (user?.unlimitedCredits) return UNLIMITED_CREDITS_BALANCE;
  return user?.credits ?? 0;
}

/**
 * Atomically deduct credits for a transcription job using conditional updateMany.
 * Prevents concurrent TOCTOU overdrafts into negative balances.
 * Unlimited accounts record usage with 0 deduction.
 */
export async function deductCredits(
  userId: string,
  credits: number,
  jobId: string,
  fileName: string
): Promise<boolean> {
  if (!Number.isFinite(credits) || credits <= 0) {
    throw new Error("Invalid credit deduction amount");
  }

  return prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({
      where: { id: userId },
      select: { unlimitedCredits: true },
    });

    if (target?.unlimitedCredits) {
      await tx.transaction.create({
        data: {
          userId,
          type: "usage",
          credits: 0,
          description: `Transcribe [${jobId.slice(-6)}]: ${fileName} (unlimited)`,
        },
      });
      return true;
    }

    const updated = await tx.user.updateMany({
      where: {
        id: userId,
        credits: { gte: credits },
      },
      data: {
        credits: { decrement: credits },
      },
    });

    if (updated.count !== 1) {
      return false;
    }

    await tx.transaction.create({
      data: {
        userId,
        type: "usage",
        credits: -credits,
        description: `Transcribe [${jobId.slice(-6)}]: ${fileName} (${credits} credits)`,
      },
    });

    return true;
  });
}

/**
 * Add credits to user account (e.g., after purchase).
 * If stripeId is provided, idempotency is guaranteed by Transaction.stripeId @unique.
 */
export async function addCredits(
  userId: string,
  credits: number,
  type: string,
  description: string,
  stripeId?: string
): Promise<{ added: boolean }> {
  if (!Number.isFinite(credits) || credits <= 0) {
    throw new Error("Invalid credit addition amount");
  }

  if (type === "refund") {
    const target = await prisma.user.findUnique({
      where: { id: userId },
      select: { unlimitedCredits: true },
    });
    if (target?.unlimitedCredits) {
      return { added: false };
    }
  }

  try {
    await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: { credits: { increment: credits } },
      }),
      prisma.transaction.create({
        data: {
          userId,
          type,
          credits,
          description,
          stripeId,
        },
      }),
    ]);

    return { added: true };
  } catch (err: unknown) {
    const prismaErr = err as { code?: string };
    if (prismaErr.code === "P2002") {
      console.log(`[credits] Duplicate payment skipped: ${stripeId}`);
      return { added: false };
    }
    throw err;
  }
}

/** Give signup bonus (5000 credits) */
export async function giveSignupBonus(userId: string): Promise<void> {
  const existing = await prisma.transaction.findFirst({
    where: { userId, type: "signup_bonus" },
  });
  if (existing) return;

  await addCredits(
    userId,
    5000,
    "signup_bonus",
    "Free signup bonus: 5,000 credits"
  );
}
