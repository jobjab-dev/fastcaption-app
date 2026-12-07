import type { Metadata } from "next";
import ContactClient from "./ContactClient";

export const metadata: Metadata = {
  title: "Contact & Support",
  description:
    "Contact FastCaption support via email, Telegram, WhatsApp, X, or our direct support form. Typical response within 24 hours.",
  alternates: {
    canonical: "https://fastcaption.app/contact",
  },
  openGraph: {
    title: "Contact & Support | FastCaption",
    description:
      "Reach the FastCaption support team via email, Telegram, WhatsApp, X, or submit a support ticket.",
    url: "https://fastcaption.app/contact",
    type: "website",
  },
};

export default function ContactPage() {
  return <ContactClient />;
}
