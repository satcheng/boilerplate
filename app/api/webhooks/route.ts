import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripe } from "@/lib/stripe/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const body = await request.text();
  const signature = request.headers.get("stripe-signature");

  if (!signature) {
    return new Response("Missing stripe-signature header", { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(
      body,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET!,
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return new Response(`Webhook signature verification failed: ${message}`, {
      status: 400,
    });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const session = event.data.object;
        if (session.mode === "subscription" && session.subscription) {
          await syncSubscription(idOf(session.subscription));
        }
        break;
      }

      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
      case "customer.subscription.paused":
      case "customer.subscription.resumed":
        await syncSubscription(event.data.object.id);
        break;

      case "invoice.paid":
      case "invoice.payment_failed": {
        const subscription =
          event.data.object.parent?.subscription_details?.subscription;
        if (subscription) {
          await syncSubscription(idOf(subscription));
        }
        break;
      }

      // Risk events: money is refunded or at risk. Decide how your app reacts
      // (notify yourself, revoke access, etc.) before going live.
      case "charge.refunded":
      case "charge.dispute.created":
      case "radar.early_fraud_warning.created":
        console.warn(`[stripe] ${event.type}: ${event.data.object.id}`);
        break;
    }
  } catch (err) {
    console.error(`[stripe] Failed to handle ${event.type}`, err);
    // A non-2xx response makes Stripe retry the event later.
    return new Response("Webhook handler failed", { status: 500 });
  }

  return NextResponse.json({ received: true });
}

function idOf(value: string | { id: string }) {
  return typeof value === "string" ? value : value.id;
}

// Always read the latest state from Stripe, so events arriving out of order
// can't leave stale data in the database.
async function syncSubscription(subscriptionId: string) {
  const subscription = await getStripe().subscriptions.retrieve(subscriptionId);
  const customerId = idOf(subscription.customer);

  const supabase = createAdminClient();

  const { data: customer, error: customerError } = await supabase
    .from("customers")
    .select("user_id")
    .eq("stripe_customer_id", customerId)
    .maybeSingle();

  if (customerError) {
    throw customerError;
  }

  // Environments that share a Stripe account (e.g. pre and pro both in test
  // mode) receive each other's events. Customers only exist in the database of
  // the environment that created them, so skip the rest instead of failing,
  // which would make Stripe retry and eventually disable the endpoint.
  if (!customer) {
    console.info(`[stripe] Skipping ${subscriptionId}: unknown customer ${customerId}`);
    return;
  }

  const item = subscription.items.data[0];

  const { error } = await supabase.from("subscriptions").upsert({
    id: subscription.id,
    user_id: customer.user_id,
    stripe_customer_id: customerId,
    status: subscription.status,
    price_id: item?.price.id ?? null,
    quantity: item?.quantity ?? null,
    cancel_at_period_end: subscription.cancel_at_period_end,
    cancel_at: subscription.cancel_at
      ? new Date(subscription.cancel_at * 1000).toISOString()
      : null,
    current_period_end: item
      ? new Date(item.current_period_end * 1000).toISOString()
      : null,
    updated_at: new Date().toISOString(),
  });

  if (error) {
    throw error;
  }
}
