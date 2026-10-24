import { readFileSync } from "node:fs";

// Stripe events the app handles (modules/billing/webhooks.ts). Used for
// `stripe listen --events` in local development and for the webhook endpoints
// of deployed environments, so all of them receive the same events.
export const STRIPE_EVENTS = [
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
  "invoice.paid",
  "invoice.payment_failed",
  "charge.refunded",
  "charge.dispute.created",
  "radar.early_fraud_warning.created",
];

/** Events handled in webhooks.ts but missing from STRIPE_EVENTS, and vice versa. */
export function findEventDrift(webhooksFile) {
  const handled = new Set(
    [...readFileSync(webhooksFile, "utf8").matchAll(/case "([a-z_.]+)":/g)].map(
      (match) => match[1],
    ),
  );
  const listed = new Set(STRIPE_EVENTS);

  return {
    notListed: [...handled].filter((event) => !listed.has(event)),
    notHandled: [...listed].filter((event) => !handled.has(event)),
  };
}
