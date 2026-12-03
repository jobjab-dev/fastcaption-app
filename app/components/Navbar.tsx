"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/app/lib/supabase/client";
import { useState, useRef, useEffect } from "react";
import type { User } from "@supabase/supabase-js";
import { useLocale } from "./LocaleProvider";
import {
  ChevronDownIcon,
  FilmIcon,
  GlobeIcon,
  LogOutIcon,
  MenuIcon,
  MicIcon,
  ScissorsIcon,
  UsersIcon,
  XIcon,
} from "./Icons";

const navLinks = [
  { href: "/", key: "nav.home" },
  { href: "/transcribe", key: "nav.transcribe" },
  { href: "/editor", key: "nav.editor" },
  { href: "/dashboard", key: "nav.dashboard" },
  { href: "/pricing", key: "nav.pricing" },
  { href: "/api-docs", key: "nav.api" },
  { href: "/affiliate", key: "nav.affiliate" },
];

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [user, setUser] = useState<User | null>(null);
  const [supabase] = useState(() => createSupabaseBrowserClient());
  const [loading, setLoading] = useState(() => Boolean(supabase));
  const { locale, setLocale, t } = useLocale();

  useEffect(() => {
    if (!supabase) return;

    supabase.auth.getUser().then(({ data: { user } }) => {
      setUser(user);
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });

    return () => subscription.unsubscribe();
  }, [supabase]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    if (menuOpen) document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [menuOpen]);

  const handleSignOut = async () => {
    setMenuOpen(false);
    setMobileNavOpen(false);
    if (supabase) {
      await supabase.auth.signOut();
    }
    router.push("/");
  };

  return (
    <>
      <nav
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 1.25rem",
          height: "56px",
          background: "var(--bg)",
          borderBottom: "1px solid var(--border)",
          position: "sticky",
          top: 0,
          zIndex: 1000,
        }}
      >
        <Link
          href="/"
          onClick={() => setMobileNavOpen(false)}
          style={{
            display: "flex",
            alignItems: "center",
            gap: "9px",
            fontWeight: 700,
            fontSize: "1.08rem",
            letterSpacing: "-0.02em",
            color: "var(--text-primary)",
            textDecoration: "none",
            flexShrink: 0,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/favicon-32x32.png"
            alt=""
            width={24}
            height={24}
            style={{ borderRadius: "5px", flexShrink: 0 }}
          />
          <span>FastCaption</span>
        </Link>

        <div className="nav-links-desktop">
          {navLinks.map(({ href, key }) => {
            const active = pathname === href || (href !== "/" && pathname.startsWith(href + "/"));
            return (
              <Link
                key={href}
                href={href}
                style={{
                  padding: "0.4rem 0.78rem",
                  borderRadius: "8px",
                  fontSize: "0.86rem",
                  fontWeight: active ? 600 : 500,
                  color: active ? "var(--nav-text-active)" : "var(--nav-text)",
                  background: active ? "var(--nav-active-bg)" : "transparent",
                  textDecoration: "none",
                  transition: "color 0.15s ease, background-color 0.15s ease",
                }}
              >
                {t(key)}
              </Link>
            );
          })}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <button
            type="button"
            onClick={() => setLocale(locale === "th" ? "en" : "th")}
            title={locale === "th" ? "Switch to English" : "เปลี่ยนเป็นภาษาไทย"}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              padding: "5px 10px",
              borderRadius: "8px",
              border: "1px solid var(--border)",
              background: "var(--surface)",
              color: "var(--text-secondary)",
              cursor: "pointer",
              fontSize: "0.78rem",
              fontWeight: 600,
              fontFamily: "inherit",
            }}
          >
            <GlobeIcon size={14} />
            <span>{locale === "th" ? "TH" : "EN"}</span>
          </button>

          <div className="auth-desktop" ref={menuRef}>
            {loading ? (
              <div
                style={{
                  width: "32px",
                  height: "32px",
                  borderRadius: "50%",
                  background: "var(--surface-2)",
                  animation: "pulse 1.5s ease infinite",
                }}
              />
            ) : user ? (
              <>
                <button
                  type="button"
                  onClick={() => setMenuOpen(!menuOpen)}
                  aria-expanded={menuOpen}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    padding: "4px 10px 4px 4px",
                    borderRadius: "99px",
                    border: "1px solid var(--border)",
                    background: menuOpen ? "var(--surface-2)" : "var(--surface)",
                    color: "var(--text-primary)",
                    cursor: "pointer",
                    fontFamily: "inherit",
                  }}
                >
                  {user.user_metadata?.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={user.user_metadata.avatar_url}
                      alt=""
                      width={26}
                      height={26}
                      style={{ borderRadius: "50%", objectFit: "cover" }}
                    />
                  ) : (
                    <div
                      style={{
                        width: "26px",
                        height: "26px",
                        borderRadius: "50%",
                        background: "var(--accent)",
                        color: "#ffffff",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontSize: "0.75rem",
                        fontWeight: 700,
                      }}
                    >
                      {(user.user_metadata?.full_name || user.email || "U")[0].toUpperCase()}
                    </div>
                  )}
                  <span style={{ fontSize: "0.84rem", fontWeight: 500 }}>
                    {(user.user_metadata?.full_name || user.email || "User").split(" ")[0]}
                  </span>
                  <ChevronDownIcon size={14} style={{ color: "var(--text-muted)" }} />
                </button>

                {menuOpen && (
                  <div
                    style={{
                      position: "absolute",
                      top: "calc(100% + 8px)",
                      right: 0,
                      width: "228px",
                      background: "var(--surface)",
                      border: "1px solid var(--border)",
                      borderRadius: "10px",
                      boxShadow: "var(--shadow)",
                      overflow: "hidden",
                      zIndex: 50,
                    }}
                  >
                    <div
                      style={{
                        padding: "12px 14px",
                        borderBottom: "1px solid var(--border)",
                      }}
                    >
                      <div
                        style={{
                          fontSize: "0.88rem",
                          fontWeight: 600,
                          color: "var(--text-primary)",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {user.user_metadata?.full_name || user.email}
                      </div>
                      <div
                        style={{
                          fontSize: "0.76rem",
                          color: "var(--text-muted)",
                          marginTop: "2px",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {user.email}
                      </div>
                    </div>

                    <Link
                      href="/dashboard"
                      onClick={() => setMenuOpen(false)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                        padding: "10px 14px",
                        fontSize: "0.85rem",
                        color: "var(--text-primary)",
                        textDecoration: "none",
                      }}
                    >
                      <FilmIcon size={15} style={{ color: "var(--text-muted)" }} />
                      <span>{t("nav.dashboard")}</span>
                    </Link>

                    <Link
                      href="/editor"
                      onClick={() => setMenuOpen(false)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                        padding: "10px 14px",
                        fontSize: "0.85rem",
                        color: "var(--text-primary)",
                        textDecoration: "none",
                      }}
                    >
                      <ScissorsIcon size={15} style={{ color: "var(--text-muted)" }} />
                      <span>{t("nav.editor")}</span>
                    </Link>

                    <Link
                      href="/transcribe"
                      onClick={() => setMenuOpen(false)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                        padding: "10px 14px",
                        fontSize: "0.85rem",
                        color: "var(--text-primary)",
                        textDecoration: "none",
                      }}
                    >
                      <MicIcon size={15} style={{ color: "var(--text-muted)" }} />
                      <span>{t("nav.transcribe")}</span>
                    </Link>

                    <Link
                      href="/affiliate"
                      onClick={() => setMenuOpen(false)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                        padding: "10px 14px",
                        fontSize: "0.85rem",
                        color: "var(--text-primary)",
                        textDecoration: "none",
                      }}
                    >
                      <UsersIcon size={15} style={{ color: "var(--text-muted)" }} />
                      <span>{t("nav.affiliate")}</span>
                    </Link>

                    <div style={{ height: "1px", background: "var(--border)" }} />

                    <button
                      type="button"
                      onClick={handleSignOut}
                      style={{
                        width: "100%",
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                        padding: "10px 14px",
                        fontSize: "0.85rem",
                        color: "var(--error)",
                        background: "transparent",
                        border: "none",
                        cursor: "pointer",
                        textAlign: "left",
                        fontFamily: "inherit",
                      }}
                    >
                      <LogOutIcon size={15} />
                      <span>{t("nav.signOut")}</span>
                    </button>
                  </div>
                )}
              </>
            ) : (
              <Link
                href="/login"
                style={{
                  padding: "0.45rem 1.05rem",
                  borderRadius: "8px",
                  fontSize: "0.86rem",
                  fontWeight: 600,
                  background: "var(--accent)",
                  color: "#ffffff",
                  textDecoration: "none",
                }}
              >
                {t("nav.login")}
              </Link>
            )}
          </div>

          <button
            type="button"
            className="hamburger-btn"
            onClick={() => setMobileNavOpen(!mobileNavOpen)}
            aria-label="Toggle menu"
            aria-expanded={mobileNavOpen}
            style={{
              display: "none",
              background: "transparent",
              border: "none",
              cursor: "pointer",
              padding: "6px",
              color: "var(--text-primary)",
            }}
          >
            {mobileNavOpen ? <XIcon size={22} /> : <MenuIcon size={22} />}
          </button>
        </div>
      </nav>

      {mobileNavOpen && (
        <div
          className="mobile-nav-overlay"
          style={{
            position: "fixed",
            top: "56px",
            left: 0,
            right: 0,
            bottom: 0,
            background: "var(--overlay-bg)",
            zIndex: 999,
          }}
          onClick={() => setMobileNavOpen(false)}
        >
          <div
            style={{
              background: "var(--surface)",
              borderBottom: "1px solid var(--border)",
              padding: "8px 0",
              animation: "slideDown 0.16s ease-out",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {navLinks.map(({ href, key }) => {
              const active = pathname === href || (href !== "/" && pathname.startsWith(href + "/"));
              return (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setMobileNavOpen(false)}
                  style={{
                    display: "block",
                    padding: "13px 20px",
                    fontSize: "0.96rem",
                    fontWeight: active ? 600 : 500,
                    color: active ? "var(--nav-text-active)" : "var(--nav-text)",
                    background: active ? "var(--nav-active-bg)" : "transparent",
                    textDecoration: "none",
                  }}
                >
                  {t(key)}
                </Link>
              );
            })}

            <div style={{ borderTop: "1px solid var(--border)", padding: "8px 0" }}>
              {user ? (
                <>
                  <div style={{ padding: "12px 20px", display: "flex", alignItems: "center", gap: "10px" }}>
                    {user.user_metadata?.avatar_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={user.user_metadata.avatar_url}
                        alt=""
                        width={30}
                        height={30}
                        style={{ borderRadius: "50%", objectFit: "cover" }}
                      />
                    ) : (
                      <div
                        style={{
                          width: "30px",
                          height: "30px",
                          borderRadius: "50%",
                          background: "var(--accent)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: "0.8rem",
                          fontWeight: 700,
                          color: "#ffffff",
                        }}
                      >
                        {(user.user_metadata?.full_name || user.email || "U")[0].toUpperCase()}
                      </div>
                    )}
                    <div>
                      <div style={{ fontSize: "0.9rem", fontWeight: 600, color: "var(--text-primary)" }}>
                        {user.user_metadata?.full_name || user.email}
                      </div>
                      <div style={{ fontSize: "0.76rem", color: "var(--text-muted)" }}>
                        {user.email}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      width: "100%",
                      padding: "13px 20px",
                      fontSize: "0.94rem",
                      color: "var(--error)",
                      background: "transparent",
                      border: "none",
                      cursor: "pointer",
                      textAlign: "left",
                      fontFamily: "inherit",
                    }}
                  >
                    <LogOutIcon size={16} />
                    <span>{t("nav.signOut")}</span>
                  </button>
                </>
              ) : (
                <Link
                  href="/login"
                  onClick={() => setMobileNavOpen(false)}
                  style={{
                    display: "block",
                    padding: "13px 20px",
                    fontSize: "0.96rem",
                    fontWeight: 600,
                    color: "var(--accent-light)",
                    textDecoration: "none",
                  }}
                >
                  {t("nav.login")}
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
