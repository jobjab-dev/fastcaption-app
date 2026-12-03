// NOWPayments — Crypto Payment Gateway
// Supports: BTC, ETH, USDT, USDC, SOL, MATIC, etc.

import crypto from "crypto";

const NOWPAYMENTS_API = "https://api.nowpayments.io/v1";

function getApiKey(): string {
  const key = process.env.NOWPAYMENTS_API_KEY;
  if (!key) throw new Error("NOWPAYMENTS_API_KEY is not set");
  return key;
}

/** Supported crypto coins — grouped by category */
export const SUPPORTED_COINS = [
  { id: "usdttrc20", name: "USDT", icon: "💵", network: "TRC-20", group: "stablecoin" },
  { id: "usdterc20", name: "USDT", icon: "💵", network: "ERC-20", group: "stablecoin" },
  { id: "usdtmatic", name: "USDT", icon: "💵", network: "Polygon", group: "stablecoin" },
  { id: "usdtarb", name: "USDT", icon: "💵", network: "Arbitrum", group: "stablecoin" },
  { id: "usdtop", name: "USDT", icon: "💵", network: "Optimism", group: "stablecoin" },
  { id: "usdtbsc", name: "USDT", icon: "💵", network: "BSC", group: "stablecoin" },
  { id: "usdc", name: "USDC", icon: "🔵", network: "ERC-20", group: "stablecoin" },
  { id: "usdcmatic", name: "USDC", icon: "🔵", network: "Polygon", group: "stablecoin" },
  { id: "usdcarb", name: "USDC", icon: "🔵", network: "Arbitrum", group: "stablecoin" },
  { id: "usdcbase", name: "USDC", icon: "🔵", network: "Base", group: "stablecoin" },
  { id: "usdcop", name: "USDC", icon: "🔵", network: "Optimism", group: "stablecoin" },
  { id: "usdcbsc", name: "USDC", icon: "🔵", network: "BSC", group: "stablecoin" },
  { id: "usdtsol", name: "USDT", icon: "💵", network: "SOL", group: "stablecoin" },
  { id: "usdcsol", name: "USDC", icon: "🔵", network: "SOL", group: "stablecoin" },
  { id: "dai", name: "DAI", icon: "📀", network: "ERC-20", group: "stablecoin" },
  { id: "btc", name: "Bitcoin", icon: "₿", network: "BTC", group: "major" },
  { id: "eth", name: "Ethereum", icon: "Ξ", network: "ETH", group: "major" },
  { id: "bnbbsc", name: "BNB", icon: "💛", network: "BSC", group: "major" },
  { id: "sol", name: "Solana", icon: "◎", network: "SOL", group: "major" },
  { id: "trx", name: "TRON", icon: "⚡", network: "TRX", group: "major" },
  { id: "doge", name: "DOGE", icon: "🐕", network: "DOGE", group: "major" },
] as const;

export type SupportedCoin = (typeof SUPPORTED_COINS)[number]["id"];

export function isSupportedCoin(coin: unknown): coin is SupportedCoin {
  return (
    typeof coin === "string" &&
    SUPPORTED_COINS.some((c) => c.id === coin)
  );
}

/** Recursively sort object keys per NOWPayments IPN canonical JSON spec. */
export function sortObjectDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortObjectDeep);
  }
  if (value !== null && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    return Object.keys(obj)
      .sort()
      .reduce((acc: Record<string, unknown>, key) => {
        acc[key] = sortObjectDeep(obj[key]);
        return acc;
      }, {});
  }
  return value;
}

/** Create a payment invoice via NOWPayments */
export async function createCryptoInvoice(params: {
  priceAmount: number;
  payCurrency: SupportedCoin;
  orderId: string;
  orderDescription: string;
  successUrl: string;
  cancelUrl: string;
  ipnCallbackUrl: string;
}) {
  const res = await fetch(`${NOWPAYMENTS_API}/invoice`, {
    method: "POST",
    headers: {
      "x-api-key": getApiKey(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      price_amount: params.priceAmount,
      price_currency: "usd",
      pay_currency: params.payCurrency,
      order_id: params.orderId,
      order_description: params.orderDescription,
      success_url: params.successUrl,
      cancel_url: params.cancelUrl,
      ipn_callback_url: params.ipnCallbackUrl,
    }),
  });

  if (!res.ok) {
    const error = await res.text();
    throw new Error(`NOWPayments API error: ${res.status} — ${error}`);
  }

  const data = await res.json();
  return {
    invoiceId: data.id as string,
    invoiceUrl: data.invoice_url as string,
    orderId: data.order_id as string,
  };
}

/** Verify NOWPayments IPN webhook signature using recursive key sort and constant-time comparison */
export function verifyNowPaymentsSignature(
  body: Record<string, unknown>,
  signature: string
): boolean {
  const secret = process.env.NOWPAYMENTS_IPN_SECRET;
  if (!secret || !signature || typeof signature !== "string") return false;

  const sorted = sortObjectDeep(body);
  const hmacHex = crypto
    .createHmac("sha512", secret)
    .update(JSON.stringify(sorted))
    .digest("hex");

  const expected = Buffer.from(hmacHex, "utf8");
  const provided = Buffer.from(signature.trim().toLowerCase(), "utf8");
  if (expected.length !== provided.length) return false;
  return crypto.timingSafeEqual(expected, provided);
}
