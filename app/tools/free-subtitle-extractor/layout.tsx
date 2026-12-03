import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Free Subtitle Converter & Extractor (SRT, VTT, ASS, TXT) — FastCaption",
  description:
    "Convert and extract clean text or convert between SRT, VTT, ASS, and Whisper JSON subtitle files instantly in your browser — 100% free, private, no upload required.",
  alternates: {
    canonical: "https://fastcaption.app/tools/free-subtitle-extractor",
  },
};

export default function FreeSubtitleExtractorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
