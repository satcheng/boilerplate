import Stripe from "stripe";

let stripe: Stripe | undefined;

/**
 * Server-only Stripe client. Created lazily so builds don't fail when the
 * env vars are not set yet.
 */
export function getStripe() {
  if (!stripe) {
    stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
      apiVersion: "2026-09-30.endive",
    });
  }
  return stripe;
}
