import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { ensureUserExistsForSupabaseUser } from "@/app/lib/auth-helpers";
import { sanitizeRedirectPath } from "@/app/lib/security";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const redirectTo = sanitizeRedirectPath(
    searchParams.get("redirectTo"),
    "/dashboard"
  );

  if (!code) {
    console.error("[auth/callback] No code in URL params");
    return NextResponse.redirect(`${origin}/login?error=auth_failed`);
  }

  const redirectUrl = new URL(redirectTo, origin);
  const response = NextResponse.redirect(redirectUrl);

  try {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return (
              request.headers
                .get("cookie")
                ?.split("; ")
                .map((c) => {
                  const [name, ...rest] = c.split("=");
                  return { name, value: rest.join("=") };
                }) ?? []
            );
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value, options }) => {
              response.cookies.set(name, value, options);
            });
          },
        },
      }
    );

    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      console.error("[auth/callback] exchangeCodeForSession error:", error.message);
      return NextResponse.redirect(`${origin}/login?error=exchange_failed`);
    }

    const {
      data: { user: supabaseUser },
    } = await supabase.auth.getUser();

    if (supabaseUser) {
      const refCookie = request.headers
        .get("cookie")
        ?.split("; ")
        .find((c) => c.startsWith("ref_code="));
      const refCode = refCookie ? decodeURIComponent(refCookie.split("=")[1] || "") : null;

      await ensureUserExistsForSupabaseUser(supabaseUser, refCode);

      if (refCookie) {
        response.cookies.set("ref_code", "", {
          maxAge: 0,
          path: "/",
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
        });
      }
    }

    return response;
  } catch (err) {
    console.error("[auth/callback] Unexpected error:", err);
    return NextResponse.redirect(`${origin}/login?error=auth_failed`);
  }
}
