import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { addCredits } from "@/app/lib/credits";
import { createCommission } from "@/app/lib/affiliate";
import { getOmise } from "@/app/lib/omise";
import { CREDIT_PACKAGES } from "@/app/lib/stripe";

function verifyOptionalOmiseSecret(request: NextRequest): boolean {
  const secret = process.env.OMISE_WEBHOOK_SECRET;
  if (!secret) return true;
  const provided = request.headers.get("x-omise-webhook-secret") || "";
  const a = Buffer.from(provided);
  const b = Buffer.from(secret);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * POST /api/omise/webhook
 * Receives Omise webhook events and re-verifies the charge directly via Omise API.
 */
export async function POST(request: NextRequest) {
  if (!verifyOptionalOmiseSecret(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const event = await request.json();
    console.log(`[omise/webhook] Event: ${event.key}`, event.data?.id);

    if (event.key === "charge.complete" && event.data?.status === "successful") {
      const chargeId = event.data?.id;
      if (!chargeId || typeof chargeId !== "string" || !chargeId.startsWith("chrg_")) {
        return NextResponse.json({ error: "Invalid charge" }, { status: 400 });
      }

      const omise = getOmise();
      let verifiedCharge;
      try {
        verifiedCharge = await omise.charges.retrieve(chargeId);
      } catch (e) {
        console.error("[omise/webhook] Failed to verify charge with Omise API:", e);
        return NextResponse.json({ error: "Charge verification failed" }, { status: 400 });
      }

      if (verifiedCharge.status !== "successful" || verifiedCharge.paid !== true) {
        return NextResponse.json({ received: true });
      }

      if ((verifiedCharge.currency || "").toLowerCase() !== "thb") {
        console.error(`[omise/webhook] Invalid currency: ${verifiedCharge.currency}`);
        return NextResponse.json({ error: "Unsupported currency" }, { status: 400 });
      }

      const metadata = verifiedCharge.metadata || {};
      const userId = metadata.userId;
      const packageId = metadata.packageId || "unknown";

      const pkg = CREDIT_PACKAGES.find((p) => p.id === packageId);
      if (!pkg || !userId) {
        return NextResponse.json({ error: "Invalid charge metadata" }, { status: 400 });
      }

      // Accept discounted THB price (or full price for any legacy pending charges)
      const validAmounts = new Set([pkg.discountThb * 100, pkg.priceThb * 100]);
      if (!validAmounts.has(verifiedCharge.amount)) {
        console.error(
          `[omise/webhook] Amount mismatch: charge=${verifiedCharge.amount}`
        );
        return NextResponse.json({ error: "Amount mismatch" }, { status: 400 });
      }

      const credits = pkg.credits;
      const txDescription = `Purchased ${packageId}: ${credits.toLocaleString()} credits (via Omise ${verifiedCharge.source?.type || "unknown"})`;

      const { added } = await addCredits(
        userId,
        credits,
        "purchase",
        txDescription,
        chargeId
      );

      if (added) {
        try {
          await createCommission(userId, chargeId, credits);
        } catch (e) {
          console.error("[affiliate] Failed to create commission:", e);
        }
      }
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("[omise/webhook] Error:", error);
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
