import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripe, CREDIT_PACKAGES, convertPrice } from "@/app/lib/stripe";
import { addCredits } from "@/app/lib/credits";
import { createCommission } from "@/app/lib/affiliate";

export async function POST(request: NextRequest) {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    console.error("[stripe/webhook] STRIPE_WEBHOOK_SECRET is not configured");
    return NextResponse.json({ error: "Webhook not configured" }, { status: 500 });
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Missing stripe-signature" }, { status: 400 });
  }

  const body = await request.text();

  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(body, signature, webhookSecret);
  } catch (err) {
    console.error("Webhook signature verification failed:", err);
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  const shouldFulfill =
    event.type === "checkout.session.completed" ||
    event.type === "checkout.session.async_payment_succeeded";

  if (shouldFulfill) {
    const session = event.data.object as Stripe.Checkout.Session;

    // For delayed methods (e.g., PromptPay), only fulfill once payment is actually paid
    if (session.payment_status !== "paid") {
      console.log(
        `[stripe/webhook] Session ${session.id} payment_status=${session.payment_status}, waiting for paid event`
      );
      return NextResponse.json({ received: true });
    }

    const userId = session.metadata?.userId;
    const packageId = session.metadata?.packageId || "unknown";
    const pkg = CREDIT_PACKAGES.find((p) => p.id === packageId);

    if (!pkg || !userId) {
      console.error(`[stripe/webhook] Invalid metadata userId=${userId} packageId=${packageId}`);
      return NextResponse.json({ error: "Invalid checkout metadata" }, { status: 400 });
    }

    const paidCurrency = (session.currency || "").toLowerCase();
    if (paidCurrency !== "thb" && paidCurrency !== "usd") {
      console.error(`[stripe/webhook] Unexpected currency: ${paidCurrency}`);
      return NextResponse.json({ error: "Unsupported currency" }, { status: 400 });
    }

    const expectedAmount = convertPrice(pkg, paidCurrency).stripeAmount;
    if (session.amount_total !== expectedAmount) {
      console.error(
        `[stripe/webhook] Amount mismatch for ${pkg.id} (${paidCurrency}): got=${session.amount_total} expected=${expectedAmount}`
      );
      return NextResponse.json({ error: "Amount mismatch" }, { status: 400 });
    }

    // Non-null idempotency key: prefer payment_intent, fall back to session.id
    const paymentRef =
      typeof session.payment_intent === "string" && session.payment_intent
        ? session.payment_intent
        : session.id;

    const credits = pkg.credits;
    const txDescription = `Purchased ${packageId}: ${credits.toLocaleString()} credits`;
    const { added } = await addCredits(
      userId,
      credits,
      "purchase",
      txDescription,
      paymentRef
    );

    if (!added) {
      console.log(`[stripe] Duplicate webhook skipped for ${paymentRef}`);
    } else {
      console.log(`[stripe] Added ${credits} credits to user ${userId}`);
      try {
        const commission = await createCommission(userId, paymentRef, credits);
        if (commission) {
          console.log(
            `[affiliate] Commission ${commission.amountThb} credits given to affiliate ${commission.affiliateId}`
          );
        }
      } catch (e) {
        console.error("[affiliate] Failed to create commission:", e);
      }
    }
  }

  return NextResponse.json({ received: true });
}
