import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/app/lib/auth-helpers";
import { getTrustedOrigin } from "@/app/lib/security";
import {
  getStripe,
  CREDIT_PACKAGES,
  detectCurrency,
  convertPrice,
  getPaymentMethods,
  type SupportedCurrency,
} from "@/app/lib/stripe";

export async function POST(request: NextRequest) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { packageId, currency: requestedCurrency } = body as {
      packageId?: string;
      currency?: unknown;
    };

    const pkg = CREDIT_PACKAGES.find((p) => p.id === packageId);
    if (!pkg) {
      return NextResponse.json({ error: "Invalid package" }, { status: 400 });
    }

    // Strictly validate currency against allowlist ("thb" | "usd")
    const normalized =
      typeof requestedCurrency === "string"
        ? requestedCurrency.trim().toLowerCase()
        : "";
    const currency: SupportedCurrency =
      normalized === "thb" || normalized === "usd"
        ? normalized
        : detectCurrency(request.headers.get("accept-language"));

    const price = convertPrice(pkg, currency);
    const paymentMethods = getPaymentMethods(currency);
    const origin = getTrustedOrigin(request);

    const stripe = getStripe();
    const session = await stripe.checkout.sessions.create({
      payment_method_types: paymentMethods,
      mode: "payment",
      customer_email: user.email || undefined,
      line_items: [
        {
          price_data: {
            currency: price.currency,
            product_data: {
              name: `FastCaption ${pkg.name} — ${pkg.credits.toLocaleString()} credits`,
              description: pkg.description,
            },
            unit_amount: price.stripeAmount,
          },
          quantity: 1,
        },
      ],
      metadata: {
        userId: user.id,
        packageId: pkg.id,
        expectedCurrency: price.currency,
      },
      success_url: `${origin}/dashboard?payment=success&credits=${pkg.credits}`,
      cancel_url: `${origin}/pricing?payment=cancelled`,
    });

    return NextResponse.json({ url: session.url });
  } catch (error) {
    console.error("[stripe/checkout] Error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Checkout failed" },
      { status: 500 }
    );
  }
}
