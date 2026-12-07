import type { Metadata, Viewport } from "next";
import { cookies, headers } from "next/headers";
import { Anuphan, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Navbar } from "./components/Navbar";
import { Footer } from "./components/Footer";
import { Providers } from "./components/Providers";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { safeJsonLd } from "./lib/security";
import { TELEGRAM_URL, X_HANDLE, X_URL } from "./lib/contact";
import type { Locale } from "./lib/i18n";

const anuphan = Anuphan({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-anuphan",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
  variable: "--font-jetbrains-mono",
});

export const viewport: Viewport = {
  themeColor: "#111315",
};

export const metadata: Metadata = {
  title: {
    default: "FastCaption — AI Subtitle Generator | Try Free",
    template: "%s | FastCaption",
  },
  description:
    "Convert audio & video to high-quality transcripts and TikTok-style .ASS subtitles with AI. Sign up free — get 5,000 credits instantly, no credit card required.",
  metadataBase: new URL("https://fastcaption.app"),
  keywords: [
    "FastCaption",
    "AI subtitle generator",
    "ASS subtitle generator",
    "SRT generator",
    "TikTok auto captions",
    "word-level subtitles",
    "video caption studio",
    "WhisperX transcription",
    "สร้างซับไตเติ้ล",
    "ทำซับ AI",
    "ซับไตเติ้ล TikTok",
    "ถอดเสียง AI",
    "ซับไตเติ้ลอัตโนมัติ",
    "ทำซับ ASS",
    "ถอดเสียงภาษาไทย",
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
    creator: `@${X_HANDLE}`,
  },
  other: {
    "google-site-verification": "google156f2901e46f7a4e",
    "msapplication-TileColor": "#111315",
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
          offerCount: 4,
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
        sameAs: [X_URL, TELEGRAM_URL],
      },
    ],
  };

  return (
    <html
      lang={initialLocale}
      className={`${anuphan.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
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
