import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getStripe } from "./stripe";

/** The signed-in user's current subscription, or null. */
export async function getActiveSubscription() {
  const supabase = await createClient();

  // RLS only returns the current user's subscriptions.
  const { data } = await supabase
    .from("subscriptions")
    .select("status, current_period_end, cancel_at_period_end, cancel_at")
    .in("status", ["active", "trialing", "past_due"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  return data;
}

// Always read the latest state from Stripe, so events arriving out of order
// can't leave stale data in the database.
export async function syncSubscription(subscriptionId: string) {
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

export function idOf(value: string | { id: string }) {
  return typeof value === "string" ? value : value.id;
}
