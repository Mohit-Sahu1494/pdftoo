import { NextResponse } from "next/server";
import { handleCashfreeWebhook } from "@/lib/cashfree-webhook";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    // Preserve exact raw request body string for Cashfree PGVerifyWebhookSignature()
    const rawBody = await request.text();
    const signatureHeader = request.headers.get("x-webhook-signature");
    const timestampHeader = request.headers.get("x-webhook-timestamp");

    const result = await handleCashfreeWebhook({
      rawBody,
      signatureHeader,
      timestampHeader,
    });

    return NextResponse.json(result.body, { status: result.status });
  } catch (err) {
    console.error("[cashfree-webhook] Unexpected route error:", err);
    return NextResponse.json(
      { error: "Webhook processing failed." },
      { status: 500 }
    );
  }
}
