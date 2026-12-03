import { prisma } from "./db";
import crypto from "crypto";

const COMMISSION_RATE = 0.2; // 20%
const COOKIE_DURATION_DAYS = 30;

/** Generate a unique referral code like "FC-a1b2c3d4" */
function generateCode(): string {
  const hex = crypto.randomBytes(4).toString("hex");
  return `FC-${hex}`;
}

/** Activate affiliate status for a user and create a referral code */
export async function activateAffiliate(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { affiliateStatus: true, referralCode: true },
  });

  if (!user) throw new Error("User not found");
  if (user.affiliateStatus === "active" && user.referralCode) {
    return { code: user.referralCode, status: "already_active" };
  }

  let code = generateCode();
  for (let attempts = 0; attempts < 5; attempts++) {
    const exists = await prisma.user.findUnique({ where: { referralCode: code } });
    if (!exists) break;
    code = generateCode();
  }

  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      affiliateStatus: "active",
      referralCode: code,
    },
    select: { referralCode: true },
  });

  return { code: updated.referralCode, status: "activated" };
}

/** Track a referral link click */
export async function trackClick(
  code: string,
  ip?: string | null,
  userAgent?: string | null
) {
  const affiliate = await prisma.user.findUnique({
    where: { referralCode: code },
    select: { id: true, affiliateStatus: true },
  });

  if (!affiliate || affiliate.affiliateStatus !== "active") {
    return null;
  }

  await prisma.affiliateClick.create({
    data: {
      code,
      ip: ip || null,
      userAgent: userAgent || null,
    },
  });

  return { affiliateId: affiliate.id, cookieDurationDays: COOKIE_DURATION_DAYS };
}

/** Bind a referrer to a new user during signup */
export async function bindReferral(newUserId: string, referralCode: string) {
  const affiliate = await prisma.user.findUnique({
    where: { referralCode },
    select: { id: true, affiliateStatus: true },
  });

  if (!affiliate || affiliate.affiliateStatus !== "active") return false;
  if (affiliate.id === newUserId) return false;

  await prisma.user.update({
    where: { id: newUserId },
    data: { referredBy: affiliate.id },
  });

  const latestClick = await prisma.affiliateClick.findFirst({
    where: { code: referralCode, convertedUserId: null },
    orderBy: { createdAt: "desc" },
    select: { id: true },
  });
  if (latestClick) {
    await prisma.affiliateClick.update({
      where: { id: latestClick.id },
      data: { convertedUserId: newUserId },
    });
  }

  return true;
}

/**
 * Create a commission for the affiliate when a referred user purchases credits.
 * Creates the Commission row first inside the same atomic transaction as the
 * credit grant so webhook retries or concurrency cannot double-pay.
 */
export async function createCommission(
  referredUserId: string,
  transactionId: string,
  purchasedCredits: number
) {
  const user = await prisma.user.findUnique({
    where: { id: referredUserId },
    select: { referredBy: true },
  });

  if (!user?.referredBy) return null;

  const affiliate = await prisma.user.findUnique({
    where: { id: user.referredBy },
    select: { id: true, affiliateStatus: true },
  });

  if (!affiliate || affiliate.affiliateStatus !== "active") return null;

  const commissionCredits = Math.round(purchasedCredits * COMMISSION_RATE);
  if (commissionCredits <= 0) return null;

  try {
    const commission = await prisma.$transaction(async (tx) => {
      // Unique constraint on Commission.transactionId guards against double-payout
      const created = await tx.commission.create({
        data: {
          affiliateId: affiliate.id,
          referredUserId,
          transactionId,
          amountThb: commissionCredits,
          status: "paid",
        },
      });

      await tx.user.update({
        where: { id: affiliate.id },
        data: { credits: { increment: commissionCredits } },
      });

      await tx.transaction.create({
        data: {
          userId: affiliate.id,
          type: "affiliate_commission",
          credits: commissionCredits,
          description: `🤝 Affiliate commission: +${commissionCredits.toLocaleString()} credits (${Math.round(COMMISSION_RATE * 100)}% of ${purchasedCredits.toLocaleString()})`,
          stripeId: `aff_${transactionId}`,
        },
      });

      return created;
    });

    return commission;
  } catch (err: unknown) {
    const prismaErr = err as { code?: string };
    if (prismaErr.code === "P2002") {
      console.log(`[affiliate] Duplicate commission skipped for tx ${transactionId}`);
      return null;
    }
    throw err;
  }
}

/** Get affiliate statistics for dashboard */
export async function getAffiliateStats(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      referralCode: true,
      affiliateStatus: true,
    },
  });

  if (!user || user.affiliateStatus !== "active" || !user.referralCode) {
    return null;
  }

  const [totalClicks, totalReferrals, commissions, recentCommissions] =
    await Promise.all([
      prisma.affiliateClick.count({
        where: { code: user.referralCode },
      }),
      prisma.user.count({
        where: { referredBy: userId },
      }),
      prisma.commission.aggregate({
        where: { affiliateId: userId },
        _sum: { amountThb: true },
        _count: true,
      }),
      prisma.commission.findMany({
        where: { affiliateId: userId },
        orderBy: { createdAt: "desc" },
        take: 20,
        select: {
          id: true,
          amountThb: true,
          status: true,
          createdAt: true,
          referredUserId: true,
        },
      }),
    ]);

  return {
    referralCode: user.referralCode,
    totalClicks,
    totalReferrals,
    totalCommissions: commissions._count,
    totalCreditsEarned: commissions._sum.amountThb || 0,
    recentCommissions,
  };
}
