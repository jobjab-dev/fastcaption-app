import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Pricing — Pay-As-You-Go AI Subtitle Credits",
  description:
    "Pay-as-you-go AI subtitle credits starting at 99 THB with PromptPay, Stripe, and crypto support. Credits never expire and new accounts receive 5,000 free credits.",
  alternates: {
    canonical: "https://fastcaption.app/pricing",
  },
  openGraph: {
    title: "Pricing — Pay-As-You-Go AI Subtitle Credits | FastCaption",
    description:
      "Pay-as-you-go AI subtitle credits starting at 99 THB with PromptPay, Stripe, and crypto. Credits never expire.",
    url: "https://fastcaption.app/pricing",
    type: "website",
  },
};

export default function PricingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
