"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useEffect, Suspense } from "react";
import { createSupabaseBrowserClient } from "@/app/lib/supabase/client";
import { useLocale } from "@/app/components/LocaleProvider";
import { MailIcon } from "@/app/components/Icons";

function sanitizeRedirect(raw: string | null): string {
  if (!raw) return "/dashboard";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return "/dashboard";
  }
  return trimmed;
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [loading, setLoading] = useState<string | null>(null);
  const [supabase] = useState(() => createSupabaseBrowserClient());
  const [checking, setChecking] = useState(() => Boolean(supabase));
  const { t, isThai } = useLocale();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [emailSent, setEmailSent] = useState(false);
  const devLoginEnabled = process.env.NEXT_PUBLIC_DEV_LOGIN === "true";

  const errorParam = searchParams.get("error");
  const redirectTo = sanitizeRedirect(searchParams.get("redirectTo"));

  const initialError = (() => {
    if (!errorParam) return null;
    if (errorParam === "exchange_failed" || errorParam === "auth_failed") {
      return isThai
        ? "เข้าสู่ระบบไม่สำเร็จ กรุณาลองใหม่อีกครั้ง"
        : "Sign-in failed. Please try again.";
    }
    if (errorParam === "timeout") {
      return isThai
        ? "ลิงก์หมดอายุหรือใช้เวลานานเกินไป กรุณาขอลิงก์ใหม่"
        : "Sign-in timed out. Please request a new link.";
    }
    return isThai ? "เกิดข้อผิดพลาดในการเข้าสู่ระบบ" : "Authentication error.";
  })();

  const [error, setError] = useState<string | null>(initialError);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        router.replace(redirectTo);
      } else {
        setChecking(false);
      }
    });
  }, [router, redirectTo, supabase]);

  if (checking) {
    return (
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
    );
  }

  const handleGoogle = async () => {
    setError(null);
    if (!supabase) {
      setError(
        isThai
          ? "ยังไม่ได้ตั้งค่า NEXT_PUBLIC_SUPABASE_URL และ NEXT_PUBLIC_SUPABASE_ANON_KEY ใน .env"
          : "NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are not configured in .env."
      );
      return;
    }
    setLoading("google");
    const callbackUrl = new URL("/api/auth/callback", window.location.origin);
    callbackUrl.searchParams.set("redirectTo", redirectTo);
    const { error: oauthErr } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: callbackUrl.toString(),
      },
    });
    if (oauthErr) {
      setError(oauthErr.message);
      setLoading(null);
    }
  };

  const handleEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!supabase) {
      setError(
        isThai
          ? "ยังไม่ได้ตั้งค่า NEXT_PUBLIC_SUPABASE_URL และ NEXT_PUBLIC_SUPABASE_ANON_KEY ใน .env"
          : "NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are not configured in .env."
      );
      return;
    }
    if (!email.trim()) return;
    if (!fullName.trim()) {
      setError(t("login.nameRequired"));
      return;
    }
    setLoading("email");
    const callbackUrl = new URL("/auth/callback", window.location.origin);
    callbackUrl.searchParams.set("redirectTo", redirectTo);
    const { error: otpErr } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: {
        emailRedirectTo: callbackUrl.toString(),
        data: {
          full_name: fullName.trim(),
        },
      },
    });
    if (otpErr) {
      setError(otpErr.message);
    } else {
      setEmailSent(true);
    }
    setLoading(null);
  };

  const handleDevLogin = async () => {
    setError(null);
    setLoading("dev");
    try {
      const res = await fetch("/api/dev/login", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Dev login failed (HTTP ${res.status})`);
      }
      window.location.assign(redirectTo);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Dev login failed");
      setLoading(null);
    }
  };

  return (
    <div
      className="page"
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        minHeight: "calc(100vh - 60px)",
      }}
    >
      <div
        className="card"
        style={{
          width: "100%",
          maxWidth: "420px",
          padding: "40px",
          textAlign: "center",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/android-chrome-192x192.png"
          alt="FastCaption"
          width={56}
          height={56}
          style={{ marginBottom: "8px", borderRadius: "14px" }}
        />
        <h1 style={{ fontSize: "1.8rem", marginBottom: "8px" }}>{t("login.title")}</h1>
        <p style={{ color: "var(--text-secondary)", marginBottom: "32px", fontSize: "0.95rem" }}>
          {t("login.desc")}
        </p>

        <button
          id="login-google"
          className="btn btn-primary btn-lg"
          style={{ width: "100%", gap: "10px", marginBottom: "20px" }}
          onClick={handleGoogle}
          disabled={loading !== null}
        >
          {loading === "google" ? (
            <>
              <span className="spinner" /> {t("login.loading")}
            </>
          ) : (
            <>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" style={{ flexShrink: 0 }}>
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
              </svg>
              {t("login.google")}
            </>
          )}
        </button>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            margin: "0 0 20px 0",
            color: "var(--text-muted)",
            fontSize: "0.8rem",
          }}
        >
          <div style={{ flex: 1, height: "1px", background: "var(--border)" }} />
          {t("login.or")}
          <div style={{ flex: 1, height: "1px", background: "var(--border)" }} />
        </div>

        {emailSent ? (
          <div className="alert alert-success" style={{ textAlign: "left", display: "flex", alignItems: "flex-start", gap: "10px" }}>
            <MailIcon size={17} style={{ marginTop: "2px" }} />
            <span>{t("login.emailSentDesc")}</span>
          </div>
        ) : (
          <form onSubmit={handleEmail} style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            <input
              id="input-name"
              type="text"
              className="input"
              placeholder={t("login.namePlaceholder")}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              disabled={loading !== null}
              autoComplete="name"
            />
            <input
              id="input-email"
              type="email"
              className="input"
              placeholder={t("login.emailPlaceholder")}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={loading !== null}
              required
              autoComplete="email"
            />
            <button
              id="login-email-submit"
              type="submit"
              className="btn btn-secondary btn-lg"
              style={{ width: "100%" }}
              disabled={loading !== null || !email.trim()}
            >
              {loading === "email" ? (
                <>
                  <span className="spinner" /> {t("login.loading")}
                </>
              ) : (
                <>
                  <MailIcon size={16} />
                  <span>{t("login.emailSubmit")}</span>
                </>
              )}
            </button>
          </form>
        )}

        {devLoginEnabled && (
          <div style={{ marginTop: "14px", paddingTop: "14px", borderTop: "1px dashed var(--border)" }}>
            <button
              id="login-dev-submit"
              type="button"
              className="btn btn-secondary"
              style={{ width: "100%", fontSize: "0.84rem" }}
              onClick={handleDevLogin}
              disabled={loading !== null}
            >
              {loading === "dev" ? (
                <>
                  <span className="spinner" /> Signing in as dev...
                </>
              ) : (
                "Local Dev Sign-In (dev@fastcaption.app)"
              )}
            </button>
          </div>
        )}

        {error && (
          <div className="alert alert-error" style={{ marginTop: "14px", textAlign: "left", fontSize: "0.88rem" }}>
            {error}
          </div>
        )}

        <p style={{ marginTop: "24px", fontSize: "0.8rem", color: "var(--text-muted)", lineHeight: 1.6 }}>
          {t("login.terms")}{" "}
          <Link href="/terms" style={{ color: "var(--accent-light)", textDecoration: "underline" }}>
            {isThai ? "ข้อกำหนดการใช้งาน" : "Terms of Service"}
          </Link>
          {" & "}
          <Link href="/privacy" style={{ color: "var(--accent-light)", textDecoration: "underline" }}>
            {isThai ? "นโยบายความเป็นส่วนตัว" : "Privacy Policy"}
          </Link>
          <br />
          <strong style={{ color: "var(--accent-light)" }}>
            {t("login.bonus", { credits: "5,000 credits" })}
          </strong>
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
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
      <LoginForm />
    </Suspense>
  );
}
