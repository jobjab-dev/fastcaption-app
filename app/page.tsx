import type { Metadata } from "next";
import { HomePageClient } from "./components/HomePageClient";

export const metadata: Metadata = {
  alternates: {
    canonical: "https://fastcaption.app",
  },
};

export default function HomePage() {
  return <HomePageClient />;
}
