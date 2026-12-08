import { type NextRequest, NextResponse } from "next/server";
import { updateSession } from "@/app/lib/supabase/middleware";

export async function proxy(request: NextRequest) {
  // Catch OAuth ?code= landing at root and forward to the callback handler
  const code = request.nextUrl.searchParams.get("code");
  const pathname = request.nextUrl.pathname;
  if (code && pathname === "/") {
    const callbackUrl = new URL("/api/auth/callback", request.url);
    callbackUrl.searchParams.set("code", code);
    return NextResponse.redirect(callbackUrl);
  }

  const response = await updateSession(request);

  // Geo-based locale detection (Vercel provides x-vercel-ip-country)
  const country = request.headers.get("x-vercel-ip-country");
  const hasLocalePref = request.cookies.has("fastcaption-locale");

  if (!hasLocalePref && country) {
    const geoLocale = country === "TH" ? "th" : "en";
    response.cookies.set("geo-locale", geoLocale, {
      path: "/",
      maxAge: 60 * 60 * 24,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });
  }

  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public image files
     * - auth callback and external webhooks / API key endpoints
     */
    "/((?!_next/static|_next/image|ffmpeg/|favicon.ico|robots\\.txt|sitemap\\.xml|site\\.webmanifest|google156f2901e46f7a4e\\.html|auth/callback|api/auth/callback|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$|api/stripe/webhook|api/omise/webhook|api/crypto/webhook|api/v1/).*)",
  ],
};
