import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe } from "./stripe";

// Tags these sessions in the Stripe Dashboard so you can track this flow.
const INTEGRATION_IDENTIFIER = "subscription-checkout-qhzmvrkt";

type Buyer = { id: string; email?: string };

/**
 * Creates a Stripe Checkout session for a subscription and returns its URL,
 * or an error if the price can't be sold.
 */
export async function startCheckout(
  buyer: Buyer,
  priceId: string,
  origin: string,
): Promise<{ url: string } | { error: string }> {
  const stripe = getStripe();

  // Only allow active recurring prices, so a user can't send any other price.
  const price = await stripe.prices.retrieve(priceId);
  if (!price.active || price.type !== "recurring") {
    return { error: "Invalid price" };
  }

  const customerId = await getOrCreateCustomer(buyer);

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: customerId,
    client_reference_id: buyer.id,
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${origin}/protected?checkout=success`,
    cancel_url: `${origin}/protected`,
    integration_identifier: INTEGRATION_IDENTIFIER,
  });

  return { url: session.url! };
}

// Postgres error code for a unique constraint violation.
const UNIQUE_VIOLATION = "23505";

/**
 * Returns the buyer's Stripe customer, creating it on first purchase.
 *
 * Safe under concurrent requests (e.g. a double click on "Subscribe"):
 * - The Stripe call uses a per-user idempotency key, so parallel requests
 *   get the same customer instead of creating one each. The SDK retries the
 *   409 Stripe returns while the first request is still in progress.
 * - If another request already inserted the row, read it back instead of
 *   failing on the primary key.
 */
async function getOrCreateCustomer(buyer: Buyer) {
  const existingId = await findCustomerId(buyer.id);
  if (existingId) {
    return existingId;
  }

  const customer = await getStripe().customers.create(
    {
      email: buyer.email,
      metadata: { supabase_user_id: buyer.id },
    },
    // Stripe keeps idempotency keys for 24 hours.
    { idempotencyKey: `customer-${buyer.id}` },
  );

  const { error } = await createAdminClient()
    .from("customers")
    .insert({ user_id: buyer.id, stripe_customer_id: customer.id });

  if (error?.code === UNIQUE_VIOLATION) {
    const winnerId = await findCustomerId(buyer.id);
    if (winnerId) {
      return winnerId;
    }
  }

  if (error) {
    throw error;
  }

  return customer.id;
}

async function findCustomerId(userId: string) {
  const { data, error } = await createAdminClient()
    .from("customers")
    .select("stripe_customer_id")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return (data?.stripe_customer_id as string | undefined) ?? null;
}
