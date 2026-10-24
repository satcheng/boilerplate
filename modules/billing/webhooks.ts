import type Stripe from "stripe";
import { getStripe } from "./stripe";
import { idOf, syncSubscription } from "./subscriptions";

/**
 * Verifies and handles a Stripe webhook. Returns the HTTP status to answer
 * with: a non-2xx response makes Stripe retry the event later.
 */
export async function handleStripeWebhook(
  body: string,
  signature: string | null,
): Promise<{ status: number; message: string }> {
  if (!signature) {
    return { status: 400, message: "Missing stripe-signature header" };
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
    return {
      status: 400,
      message: `Webhook signature verification failed: ${message}`,
    };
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
    return { status: 500, message: "Webhook handler failed" };
  }

  return { status: 200, message: "received" };
}
