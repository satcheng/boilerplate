import { NextResponse } from "next/server";
import { handleStripeWebhook } from "@/modules/billing";

export async function POST(request: Request) {
  const { status, message } = await handleStripeWebhook(
    await request.text(),
    request.headers.get("stripe-signature"),
  );

  if (status !== 200) {
    return new Response(message, { status });
  }

  return NextResponse.json({ received: true });
}
