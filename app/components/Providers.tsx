"use client";

import { LocaleProvider } from "./LocaleProvider";
import type { Locale } from "@/app/lib/i18n";

export function Providers({
  children,
  initialLocale = "en",
}: {
  children: React.ReactNode;
  initialLocale?: Locale;
}) {
  return <LocaleProvider initialLocale={initialLocale}>{children}</LocaleProvider>;
}
