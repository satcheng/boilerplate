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

async function getOrCreateCustomer(buyer: Buyer) {
  const admin = createAdminClient();

  const { data: existing } = await admin
    .from("customers")
    .select("stripe_customer_id")
    .eq("user_id", buyer.id)
    .maybeSingle();

  if (existing) {
    return existing.stripe_customer_id as string;
  }

  const customer = await getStripe().customers.create({
    email: buyer.email,
    metadata: { supabase_user_id: buyer.id },
  });

  const { error } = await admin
    .from("customers")
    .insert({ user_id: buyer.id, stripe_customer_id: customer.id });

  if (error) {
    throw error;
  }

  return customer.id;
}
