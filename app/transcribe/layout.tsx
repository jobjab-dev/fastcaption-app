import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Transcribe",
  robots: { index: false, follow: false },
};

export default function TranscribeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
