import { prisma } from "@/app/lib/db";
import { getSupabaseUser } from "@/app/lib/supabase/server";
import type { User as SupabaseUser } from "@supabase/supabase-js";

function isEmailVerified(supabaseUser: SupabaseUser): boolean {
  return Boolean(
    supabaseUser.email &&
      (supabaseUser.email_confirmed_at || supabaseUser.confirmed_at)
  );
}

/**
 * Get the authenticated app user from the database.
 * Returns the Prisma User object or null if not authenticated.
 */
export async function getAuthUser() {
  const supabaseUser = await getSupabaseUser();
  if (!supabaseUser) return null;

  // Primary lookup by Supabase Auth ID
  let user = await prisma.user.findUnique({
    where: { supabaseUserId: supabaseUser.id },
  });

  // Fallback: link by verified email only (prevents unverified-email account takeover)
  if (!user && supabaseUser.email && isEmailVerified(supabaseUser)) {
    const existing = await prisma.user.findUnique({
      where: { email: supabaseUser.email },
    });
    if (existing) {
      user = await prisma.user.update({
        where: { id: existing.id },
        data: { supabaseUserId: supabaseUser.id },
      });
    }
  }

  return user;
}

/**
 * Ensure a Prisma User record exists for the given Supabase Auth user.
 * Creates the user record on first login and binds any active referral cookie.
 */
export async function ensureUserExistsForSupabaseUser(
  supabaseUser: SupabaseUser,
  explicitRefCode?: string | null
) {
  let user = await prisma.user.findUnique({
    where: { supabaseUserId: supabaseUser.id },
  });
  if (user) return user;

  const userEmail = supabaseUser.email || `${supabaseUser.id}@unknown.user`;
  const userName =
    supabaseUser.user_metadata?.full_name ||
    supabaseUser.user_metadata?.name ||
    supabaseUser.email?.split("@")[0] ||
    "User";

  // Check if an account already exists with this email
  if (supabaseUser.email) {
    const existingByEmail = await prisma.user.findUnique({
      where: { email: supabaseUser.email },
    });
    if (existingByEmail) {
      if (!isEmailVerified(supabaseUser)) {
        // Refuse to overwrite supabaseUserId for an unverified email identity
        return null;
      }
      user = await prisma.user.update({
        where: { id: existingByEmail.id },
        data: { supabaseUserId: supabaseUser.id },
      });
      return user;
    }
  }

  try {
    user = await prisma.user.create({
      data: {
        supabaseUserId: supabaseUser.id,
        email: userEmail,
        name: userName,
        image: supabaseUser.user_metadata?.avatar_url || null,
        credits: 5000,
      },
    });
  } catch (err: unknown) {
    const prismaErr = err as { code?: string };
    if (prismaErr.code === "P2002" && isEmailVerified(supabaseUser)) {
      user = await prisma.user.update({
        where: { email: userEmail },
        data: { supabaseUserId: supabaseUser.id },
      });
      return user;
    }
    throw err;
  }

  // Record signup bonus transaction
  await prisma.transaction.create({
    data: {
      userId: user.id,
      type: "signup_bonus",
      credits: 5000,
      description: "สมัครใหม่ — รับ 5,000 credits ฟรี",
    },
  });

  // Bind referral if ref cookie exists and referrer is active
  try {
    let refCode = explicitRefCode ?? null;
    let cookieStore: Awaited<ReturnType<typeof import("next/headers").cookies>> | null = null;
    if (!refCode) {
      const { cookies } = await import("next/headers");
      cookieStore = await cookies();
      refCode = cookieStore.get("ref_code")?.value ?? null;
    }
    if (refCode) {
      const referrer = await prisma.user.findUnique({
        where: { referralCode: refCode },
        select: { id: true, affiliateStatus: true },
      });
      if (
        referrer &&
        referrer.affiliateStatus === "active" &&
        referrer.id !== user.id
      ) {
        await prisma.user.update({
          where: { id: user.id },
          data: { referredBy: referrer.id },
        });
        const latestClick = await prisma.affiliateClick.findFirst({
          where: { code: refCode, convertedUserId: null },
          orderBy: { createdAt: "desc" },
          select: { id: true },
        });
        if (latestClick) {
          await prisma.affiliateClick.update({
            where: { id: latestClick.id },
            data: { convertedUserId: user.id },
          });
        }
        cookieStore?.delete("ref_code");
      }
    }
  } catch {
    // Non-critical if cookie mutation is disallowed in current context
  }

  return user;
}

/**
 * Ensure a Prisma User record exists for the current Supabase Auth session user.
 */
export async function ensureUserExists() {
  const supabaseUser = await getSupabaseUser();
  if (!supabaseUser) return null;
  return ensureUserExistsForSupabaseUser(supabaseUser);
}
