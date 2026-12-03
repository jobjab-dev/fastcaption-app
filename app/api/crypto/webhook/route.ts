import { NextRequest, NextResponse } from "next/server";
import { verifyNowPaymentsSignature } from "@/app/lib/nowpayments";
import { addCredits } from "@/app/lib/credits";
import { createCommission } from "@/app/lib/affiliate";
import { CREDIT_PACKAGES } from "@/app/lib/stripe";

/**
 * POST /api/crypto/webhook
 * Receives NOWPayments IPN (Instant Payment Notification) callbacks.
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const signature = request.headers.get("x-nowpayments-sig") || "";

    if (!verifyNowPaymentsSignature(body, signature)) {
      console.error("[crypto/webhook] Invalid signature");
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }

    console.log(
      `[crypto/webhook] Status: ${body.payment_status}, Order: ${body.order_id}`
    );

    if (body.payment_status === "finished") {
      const orderId = typeof body.order_id === "string" ? body.order_id : "";
      const parts = orderId.split("::");
      if (parts.length < 3) {
        return NextResponse.json({ error: "Invalid order_id" }, { status: 400 });
      }

      const [userId, packageId] = parts;
      const pkg = CREDIT_PACKAGES.find((p) => p.id === packageId);
      if (!pkg || !userId) {
        return NextResponse.json({ error: "Invalid package or user" }, { status: 400 });
      }

      if (!body.payment_id) {
        return NextResponse.json({ error: "Missing payment_id" }, { status: 400 });
      }

      const priceCurrency = String(body.price_currency || "").toLowerCase();
      const priceAmount = Number(body.price_amount);
      if (
        priceCurrency !== "usd" ||
        !Number.isFinite(priceAmount) ||
        priceAmount < pkg.discountUsd - 0.01
      ) {
        console.error(
          `[crypto/webhook] Amount/currency mismatch: ${priceAmount} ${priceCurrency}`
        );
        return NextResponse.json({ error: "Amount mismatch" }, { status: 400 });
      }

      const paymentRef = `nowpay_${String(body.payment_id)}`;
      const txDescription = `Purchased ${packageId}: ${pkg.credits.toLocaleString()} credits (via Crypto ${String(body.pay_currency || "unknown")})`;

      const { added } = await addCredits(
        userId,
        pkg.credits,
        "purchase",
        txDescription,
        paymentRef
      );

      if (added) {
        try {
          await createCommission(userId, paymentRef, pkg.credits);
        } catch (e) {
          console.error("[affiliate] Failed to create commission:", e);
        }
      }
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("[crypto/webhook] Error:", error);
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
