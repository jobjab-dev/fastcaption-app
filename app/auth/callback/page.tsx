"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createSupabaseBrowserClient } from "@/app/lib/supabase/client";

function sanitizeClientRedirect(raw: string | null): string {
  if (!raw) return "/dashboard";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return "/dashboard";
  }
  return trimmed;
}

/**
 * Client-side auth callback handler.
 * Handles both PKCE (?code=) and implicit hash-fragment sessions cleanly.
 */
function CallbackHandler() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [supabase] = useState(() => createSupabaseBrowserClient());

  useEffect(() => {
    if (!supabase) {
      router.replace("/login?error=auth_failed");
      return;
    }
    let cancelled = false;
    let subscription: { unsubscribe: () => void } | null = null;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const finishLogin = async (dest: string) => {
      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
      try {
        await fetch("/api/auth/sync", { method: "POST" });
      } catch (e) {
        console.error("[auth/callback] DB sync error:", e);
      }
      if (!cancelled) {
        router.replace(dest);
      }
    };

    const run = async () => {
      const code = searchParams.get("code");
      const redirectTo = sanitizeClientRedirect(searchParams.get("redirectTo"));

      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) {
          console.error("[auth/callback] Code exchange error:", error.message);
          if (!cancelled) router.replace("/login?error=exchange_failed");
          return;
        }
      }

      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        await finishLogin(redirectTo);
        return;
      }

      const { data: authListener } = supabase.auth.onAuthStateChange(
        async (event, session) => {
          if (event === "SIGNED_IN" && session) {
            await finishLogin(redirectTo);
          }
        }
      );
      subscription = authListener.subscription;

      timeoutId = setTimeout(() => {
        if (!cancelled) {
          console.error("[auth/callback] Timeout — no session established");
          router.replace("/login?error=timeout");
        }
      }, 10000);
    };

    run();

    return () => {
      cancelled = true;
      subscription?.unsubscribe();
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [router, searchParams, supabase]);

  return (
    <div
      className="page"
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        minHeight: "calc(100vh - 60px)",
        flexDirection: "column",
        gap: "16px",
      }}
    >
      <span className="spinner spinner-lg" />
      <p style={{ color: "var(--text-secondary)", fontSize: "0.95rem" }}>
        Signing you in...
      </p>
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <div
          className="page"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            minHeight: "calc(100vh - 60px)",
          }}
        >
          <span className="spinner spinner-lg" />
        </div>
      }
    >
      <CallbackHandler />
    </Suspense>
  );
}
