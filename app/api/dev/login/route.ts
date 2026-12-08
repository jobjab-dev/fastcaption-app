import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { createSupabaseAdmin } from "@/app/lib/supabase/admin";
import { ensureUserExistsForSupabaseUser } from "@/app/lib/auth-helpers";

function isLocalhostRequest(req: NextRequest): boolean {
  const hostHeader = (req.headers.get("host") || "").toLowerCase();
  const hostname = req.nextUrl.hostname.toLowerCase();
  const isLocalHost =
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostHeader.startsWith("localhost:") ||
    hostHeader === "localhost" ||
    hostHeader.startsWith("127.0.0.1:") ||
    hostHeader === "127.0.0.1";
  return isLocalHost;
}

/**
 * POST /api/dev/login
 * Strictly localhost-only, non-Vercel sign-in for the local dev test account.
 * Signs in via real Supabase Auth and sets genuine session cookies.
 */
export async function POST(req: NextRequest) {
  if (
    process.env.VERCEL === "1" ||
    process.env.NEXT_PUBLIC_DEV_LOGIN !== "true" ||
    !isLocalhostRequest(req)
  ) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const email = process.env.DEV_TEST_EMAIL?.trim();
  const password = process.env.DEV_TEST_PASSWORD?.trim();
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!email || !password || !supabaseUrl || !supabaseAnonKey) {
    return NextResponse.json(
      { error: "Local dev login is not configured in .env" },
      { status: 500 }
    );
  }

  const pendingCookies: Array<{
    name: string;
    value: string;
    options?: Record<string, unknown>;
  }> = [];

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return req.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const c of cookiesToSet) {
          pendingCookies.push({
            name: c.name,
            value: c.value,
            options: c.options as Record<string, unknown> | undefined,
          });
        }
      },
    },
  });

  let signedInUser = null;

  const { data: pwData, error: pwErr } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (!pwErr && pwData.user) {
    signedInUser = pwData.user;
  } else {
    // Fallback via admin magiclink + verifyOtp if password auth is disabled in Supabase
    const admin = createSupabaseAdmin();
    if (!admin) {
      return NextResponse.json(
        { error: pwErr?.message || "Supabase admin unavailable" },
        { status: 500 }
      );
    }
    const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
      type: "magiclink",
      email,
    });
    const tokenHash = linkData?.properties?.hashed_token;
    if (linkErr || !tokenHash) {
      return NextResponse.json(
        { error: linkErr?.message || pwErr?.message || "Dev login failed" },
        { status: 500 }
      );
    }
    const { data: otpData, error: otpErr } = await supabase.auth.verifyOtp({
      token_hash: tokenHash,
      type: "magiclink",
    });
    if (otpErr || !otpData.user) {
      return NextResponse.json(
        { error: otpErr?.message || "Dev OTP verification failed" },
        { status: 500 }
      );
    }
    signedInUser = otpData.user;
  }

  await ensureUserExistsForSupabaseUser(signedInUser);

  const response = NextResponse.json({
    ok: true,
    email: signedInUser.email,
  });

  for (const c of pendingCookies) {
    response.cookies.set(c.name, c.value, c.options);
  }

  return response;
}
