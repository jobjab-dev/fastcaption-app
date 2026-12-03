import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import "./globals.css";
import { Navbar } from "./components/Navbar";
import { Footer } from "./components/Footer";
import { Providers } from "./components/Providers";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { safeJsonLd } from "./lib/security";
import type { Locale } from "./lib/i18n";

export const viewport: Viewport = {
  themeColor: "#111315",
};

export const metadata: Metadata = {
  title: "FastCaption — AI Subtitle Generator | Try Free",
  description:
    "Convert audio & video to high-quality transcripts and TikTok-style .ASS subtitles with AI. Sign up free — get 5,000 credits instantly, no credit card required.",
  metadataBase: new URL("https://fastcaption.app"),
  keywords: [
    // Brand
    "FastCaption",
    // English
    "subtitle generator",
    "AI subtitles",
    "ASS subtitle generator",
    "SRT generator",
    "TikTok subtitles",
    "audio transcription",
    "speech to text",
    "video captions",
    "auto subtitle",
    "AI transcription",
    "word-level subtitles",
    "video subtitle maker",
    "audio to text converter",
    "free subtitle generator",
    "subtitle editor online",
    "WhisperX transcription",
    // Thai — ไทย
    "สร้างซับไตเติ้ล",
    "ซับไตเติ้ล ฟรี",
    "ทำซับ AI",
    "ซับไตเติ้ล TikTok",
    "ถอดเสียง AI",
    "แปลงเสียงเป็นข้อความ",
    "ซับไตเติ้ลอัตโนมัติ",
    "แคปชั่นวิดีโอ",
    "ซับ ASS",
    "ทำซับไตเติ้ลฟรี",
    "ถอดเสียงภาษาไทย",
    // Chinese — 中文
    "AI字幕生成器",
    "自动字幕",
    "语音转文字",
    "视频字幕制作",
    "TikTok字幕",
    "音频转录",
    "免费字幕生成",
    // Japanese — 日本語
    "AI字幕生成",
    "自動字幕",
    "音声テキスト変換",
    "動画字幕作成",
    "TikTok字幕メーカー",
    "文字起こしAI",
    // Korean — 한국어
    "AI 자막 생성기",
    "자동 자막",
    "음성을 텍스트로",
    "동영상 자막 만들기",
    "TikTok 자막",
    "음성 변환",
    // Vietnamese — Tiếng Việt
    "tạo phụ đề AI",
    "phụ đề tự động",
    "chuyển giọng nói thành văn bản",
    "phụ đề TikTok",
    "phụ đề video",
    // Indonesian — Bahasa Indonesia
    "pembuat subtitle AI",
    "subtitle otomatis",
    "konversi suara ke teks",
    "subtitle TikTok",
    // Spanish — Español
    "generador de subtítulos AI",
    "subtítulos automáticos",
    "transcripción de audio",
    "subtítulos TikTok",
    // Portuguese — Português
    "gerador de legendas AI",
    "legendas automáticas",
    "transcrição de áudio",
    "legendas TikTok",
  ],
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon-16x16.png", sizes: "16x16", type: "image/png" },
      { url: "/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/android-chrome-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/android-chrome-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
    shortcut: "/favicon.ico",
  },
  manifest: "/site.webmanifest",
  openGraph: {
    type: "website",
    title: "FastCaption — AI Subtitle Generator | Try Free",
    description:
      "Convert audio to subtitles with AI in seconds. Get 5,000 free credits on signup — no credit card required.",
    siteName: "FastCaption",
    url: "https://fastcaption.app",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "FastCaption — AI Subtitle Generator",
        type: "image/png",
      },
    ],
    locale: "en_US",
    alternateLocale: ["th_TH"],
  },
  twitter: {
    card: "summary_large_image",
    title: "FastCaption — AI Subtitle Generator | Try Free",
    description:
      "Convert audio to subtitles with AI in seconds. Get 5,000 free credits on signup!",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "FastCaption — AI Subtitle Generator",
      },
    ],
    creator: "@fastcaption",
  },
  alternates: {
    canonical: "https://fastcaption.app",
  },
  other: {
    "google-site-verification": "google156f2901e46f7a4e",
    "msapplication-TileColor": "#0a0a0a",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const headerStore = await headers();
  const savedLocale = cookieStore.get("fastcaption-locale")?.value;
  const geoLocale = cookieStore.get("geo-locale")?.value;
  const acceptLang = headerStore.get("accept-language") || "";
  const initialLocale: Locale =
    savedLocale === "th" || savedLocale === "en"
      ? savedLocale
      : geoLocale === "th" || geoLocale === "en"
        ? geoLocale
        : acceptLang.includes("th")
          ? "th"
          : "en";

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        name: "FastCaption",
        url: "https://fastcaption.app",
        description:
          "AI-powered subtitle generator. Convert audio & video to SRT, ASS, and TXT subtitles instantly.",
        inLanguage: ["en", "th"],
      },
      {
        "@type": "SoftwareApplication",
        name: "FastCaption",
        url: "https://fastcaption.app",
        applicationCategory: "MultimediaApplication",
        operatingSystem: "Web",
        description:
          "AI subtitle generator for TikTok, YouTube, and social media. Supports SRT, ASS, JSON, and TXT formats with word-level timing.",
        offers: {
          "@type": "AggregateOffer",
          lowPrice: "0",
          highPrice: "1299",
          priceCurrency: "THB",
          offerCount: 3,
        },
        featureList: [
          "AI speech-to-text transcription",
          "TikTok-style ASS subtitles",
          "SRT and TXT export",
          "Multi-language support",
          "Word-level timestamp accuracy",
        ],
      },
      {
        "@type": "Organization",
        name: "FastCaption",
        url: "https://fastcaption.app",
        logo: "https://fastcaption.app/android-chrome-512x512.png",
      },
    ],
  };

  return (
    <html lang={initialLocale} suppressHydrationWarning>
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }}
        />
        <meta name="msapplication-TileImage" content="/android-chrome-192x192.png" />
      </head>
      <body>
        <Providers initialLocale={initialLocale}>
          <Navbar />
          {children}
          <Footer />
        </Providers>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
