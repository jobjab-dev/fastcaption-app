"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLocale } from "./LocaleProvider";
import { TELEGRAM_URL, WHATSAPP_URL, X_URL } from "@/app/lib/contact";

const toolLinks = [
  { href: "/tools/tiktok-auto-caption", en: "TikTok Auto Captions", th: "ซับไตเติ้ล TikTok อัตโนมัติ" },
  { href: "/tools/youtube-subtitle-generator", en: "YouTube Subtitles", th: "สร้างซับ YouTube" },
  { href: "/tools/add-subtitles-to-reels", en: "Reels Captions", th: "ทำซับ Instagram Reels" },
  { href: "/tools/premiere-pro-caption-alternative", en: "Premiere Pro Alternative", th: "ใช้คู่ Premiere Pro" },
  { href: "/tools/free-subtitle-extractor", en: "Subtitle Extractor", th: "แยกซับ .SRT / .ASS ฟรี" },
];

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
        background: "var(--bg)",
        padding: "24px 20px",
      }}
    >
      <div
        style={{
          maxWidth: "1120px",
          margin: "0 auto",
          display: "flex",
          flexDirection: "column",
          gap: "16px",
        }}
      >
        <nav
          aria-label="Subtitle tools"
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: "10px 18px",
            paddingBottom: "14px",
            borderBottom: "1px solid var(--border)",
            fontSize: "0.8rem",
            color: "var(--text-muted)",
          }}
        >
          <span style={{ fontWeight: 600, color: "var(--text-secondary)" }}>
            {isThai ? "เครื่องมือ:" : "Tools:"}
          </span>
          {toolLinks.map((tool) => (
            <Link
              key={tool.href}
              href={tool.href}
              style={{ color: "var(--text-secondary)", textDecoration: "none" }}
            >
              {isThai ? tool.th : tool.en}
            </Link>
          ))}
        </nav>

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px 24px",
            fontSize: "0.84rem",
            color: "var(--text-muted)",
          }}
        >
          <span>© 2026 FastCaption</span>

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
            <Link href="/contact" style={{ color: "var(--text-secondary)", textDecoration: "none" }}>
              {isThai ? "ติดต่อเรา" : "Contact"}
            </Link>
            <a
              href={TELEGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: "var(--text-secondary)", textDecoration: "none" }}
            >
              Telegram
            </a>
            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: "var(--text-secondary)", textDecoration: "none" }}
            >
              WhatsApp
            </a>
            <a
              href={X_URL}
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: "var(--text-secondary)", textDecoration: "none" }}
            >
              X
            </a>
            <Link href="/privacy" style={{ color: "var(--accent-light)", textDecoration: "none" }}>
              {isThai ? "ความเป็นส่วนตัว" : "Privacy Policy"}
            </Link>
            <Link href="/terms" style={{ color: "var(--accent-light)", textDecoration: "none" }}>
              {isThai ? "ข้อกำหนดการใช้งาน" : "Terms of Service"}
            </Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}
