"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocale } from "./LocaleProvider";

export function Footer() {
  const pathname = usePathname();
  const { isThai } = useLocale();

  if (pathname?.startsWith("/editor")) {
    return null;
  }

  return (
    <footer
      style={{
        marginTop: "auto",
        borderTop: "1px solid var(--border)",
        background: "rgba(11, 14, 23, 0.7)",
        padding: "24px 20px",
      }}
    >
      <div
        style={{
          maxWidth: "1120px",
          margin: "0 auto",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px 24px",
          fontSize: "0.84rem",
          color: "var(--text-muted)",
        }}
      >
        <span>© 2026 FastCaption. {isThai ? "สงวนลิขสิทธิ์" : "All rights reserved."}</span>

        <nav
          aria-label="Footer navigation"
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: "18px",
          }}
        >
          <Link href="/pricing" style={{ color: "var(--text-secondary)", textDecoration: "none" }}>
            {isThai ? "ราคา" : "Pricing"}
          </Link>
          <Link href="/api-docs" style={{ color: "var(--text-secondary)", textDecoration: "none" }}>
            API
          </Link>
          <Link href="/blog" style={{ color: "var(--text-secondary)", textDecoration: "none" }}>
            {isThai ? "บทความ" : "Blog"}
          </Link>
          <Link href="/privacy" style={{ color: "var(--accent-light)", textDecoration: "none" }}>
            {isThai ? "ความเป็นส่วนตัว" : "Privacy Policy"}
          </Link>
          <Link href="/terms" style={{ color: "var(--accent-light)", textDecoration: "none" }}>
            {isThai ? "ข้อกำหนดการใช้งาน" : "Terms of Service"}
          </Link>
        </nav>
      </div>
    </footer>
  );
}
