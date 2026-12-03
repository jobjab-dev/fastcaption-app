import type { Metadata } from "next";
import { PrivacyContent } from "./PrivacyContent";

export const metadata: Metadata = {
  title: "Privacy Policy | FastCaption",
  description:
    "How FastCaption collects, uses, stores, and protects your personal data, media uploads, and AI-generated subtitles under PDPA, GDPR, and global privacy laws.",
  alternates: {
    canonical: "https://fastcaption.app/privacy",
  },
  openGraph: {
    title: "Privacy Policy | FastCaption",
    description:
      "Privacy Policy for FastCaption — AI Subtitle Generator & Studio.",
    url: "https://fastcaption.app/privacy",
    type: "website",
  },
};

export default function PrivacyPage() {
  return <PrivacyContent />;
}
