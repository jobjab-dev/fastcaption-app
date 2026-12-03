import type { Metadata } from "next";
import { TermsContent } from "./TermsContent";

export const metadata: Metadata = {
  title: "Terms of Service | FastCaption",
  description:
    "Terms of Service for FastCaption — credits, payments, refunds, acceptable use, intellectual property, and API usage guidelines.",
  alternates: {
    canonical: "https://fastcaption.app/terms",
  },
  openGraph: {
    title: "Terms of Service | FastCaption",
    description:
      "Terms of Service for FastCaption — AI Subtitle Generator & Studio.",
    url: "https://fastcaption.app/terms",
    type: "website",
  },
};

export default function TermsPage() {
  return <TermsContent />;
}
