import { createClient } from "@/lib/supabase/server";
import { getStripe } from "./stripe";

/**
 * Opens the Stripe Customer Portal, where users manage or cancel their plan.
 * Returns null if the signed-in user has never paid.
 */
export async function openCustomerPortal(origin: string) {
  const supabase = await createClient();

  // RLS only returns the current user's row.
  const { data: customer } = await supabase
    .from("customers")
    .select("stripe_customer_id")
    .maybeSingle();

  if (!customer) {
    return null;
  }

  const session = await getStripe().billingPortal.sessions.create({
    customer: customer.stripe_customer_id,
    return_url: `${origin}/protected`,
  });

  return session.url;
}
