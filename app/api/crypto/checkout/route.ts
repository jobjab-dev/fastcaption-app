import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/app/lib/auth-helpers";
import { getTrustedOrigin } from "@/app/lib/security";
import { CREDIT_PACKAGES } from "@/app/lib/stripe";
import { createCryptoInvoice, isSupportedCoin } from "@/app/lib/nowpayments";

/**
 * POST /api/crypto/checkout
 * Creates a NOWPayments invoice for crypto payments.
 */
export async function POST(request: NextRequest) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { packageId, coin } = await request.json();

    const pkg = CREDIT_PACKAGES.find((p) => p.id === packageId);
    if (!pkg) {
      return NextResponse.json({ error: "Invalid package" }, { status: 400 });
    }

    if (!isSupportedCoin(coin)) {
      return NextResponse.json({ error: "Unsupported cryptocurrency" }, { status: 400 });
    }

    const origin = getTrustedOrigin(request);

    const result = await createCryptoInvoice({
      priceAmount: pkg.discountUsd,
      payCurrency: coin,
      orderId: `${user.id}::${pkg.id}::${Date.now()}`,
      orderDescription: `FastCaption ${pkg.name} — ${pkg.credits.toLocaleString()} credits`,
      successUrl: `${origin}/dashboard?payment=success&credits=${pkg.credits}`,
      cancelUrl: `${origin}/pricing?payment=cancelled`,
      ipnCallbackUrl: `${origin}/api/crypto/webhook`,
    });

    return NextResponse.json({
      invoiceUrl: result.invoiceUrl,
      invoiceId: result.invoiceId,
    });
  } catch (error) {
    console.error("[crypto/checkout] Error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Checkout failed" },
      { status: 500 }
    );
  }
}
