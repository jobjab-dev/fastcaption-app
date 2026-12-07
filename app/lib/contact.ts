export const SUPPORT_EMAIL =
  process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "support@fastcaption.app";

export const X_HANDLE = (
  process.env.NEXT_PUBLIC_X_HANDLE || "jobjab_eth"
).replace(/^@/, "");

export const X_URL = `https://x.com/${X_HANDLE}`;

export const TELEGRAM_HANDLE = (
  process.env.NEXT_PUBLIC_TELEGRAM_HANDLE || "jobjab123"
).replace(/^@/, "");

export const TELEGRAM_URL = `https://t.me/${TELEGRAM_HANDLE}`;

export const WHATSAPP_NUMBER = (
  process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || "+66956015509"
).trim();

export const WHATSAPP_DIGITS = WHATSAPP_NUMBER.replace(/[^0-9]/g, "");

export const WHATSAPP_DISPLAY =
  WHATSAPP_NUMBER === "+66956015509" ? "+66 95 601 5509" : WHATSAPP_NUMBER;

export const WHATSAPP_URL = `https://wa.me/${WHATSAPP_DIGITS}`;

export const CONTACT_TOPICS = ["billing", "bug", "api", "general"] as const;
export type ContactTopic = (typeof CONTACT_TOPICS)[number];
