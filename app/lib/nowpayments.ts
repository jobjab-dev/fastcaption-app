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
  { id: "usdttrc20", name: "USDT", icon: "USDT", network: "TRC-20", group: "stablecoin" },
  { id: "usdterc20", name: "USDT", icon: "USDT", network: "ERC-20", group: "stablecoin" },
  { id: "usdtmatic", name: "USDT", icon: "USDT", network: "Polygon", group: "stablecoin" },
  { id: "usdtarb", name: "USDT", icon: "USDT", network: "Arbitrum", group: "stablecoin" },
  { id: "usdtop", name: "USDT", icon: "USDT", network: "Optimism", group: "stablecoin" },
  { id: "usdtbsc", name: "USDT", icon: "USDT", network: "BSC", group: "stablecoin" },
  { id: "usdc", name: "USDC", icon: "USDC", network: "ERC-20", group: "stablecoin" },
  { id: "usdcmatic", name: "USDC", icon: "USDC", network: "Polygon", group: "stablecoin" },
  { id: "usdcarb", name: "USDC", icon: "USDC", network: "Arbitrum", group: "stablecoin" },
  { id: "usdcbase", name: "USDC", icon: "USDC", network: "Base", group: "stablecoin" },
  { id: "usdcop", name: "USDC", icon: "USDC", network: "Optimism", group: "stablecoin" },
  { id: "usdcbsc", name: "USDC", icon: "USDC", network: "BSC", group: "stablecoin" },
  { id: "usdtsol", name: "USDT", icon: "USDT", network: "SOL", group: "stablecoin" },
  { id: "usdcsol", name: "USDC", icon: "USDC", network: "SOL", group: "stablecoin" },
  { id: "dai", name: "DAI", icon: "DAI", network: "ERC-20", group: "stablecoin" },
  { id: "btc", name: "Bitcoin", icon: "BTC", network: "BTC", group: "major" },
  { id: "eth", name: "Ethereum", icon: "ETH", network: "ETH", group: "major" },
  { id: "bnbbsc", name: "BNB", icon: "BNB", network: "BSC", group: "major" },
  { id: "sol", name: "Solana", icon: "SOL", network: "SOL", group: "major" },
  { id: "trx", name: "TRON", icon: "TRX", network: "TRX", group: "major" },
  { id: "doge", name: "DOGE", icon: "DOGE", network: "DOGE", group: "major" },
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
