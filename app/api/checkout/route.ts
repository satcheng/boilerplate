import { NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// Tags these sessions in the Stripe Dashboard so you can track this flow.
const INTEGRATION_IDENTIFIER = "subscription-checkout-qhzmvrkt";

export async function POST(request: Request) {
  const origin = new URL(request.url).origin;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.redirect(`${origin}/auth/login`, 303);
  }

  const formData = await request.formData();
  const priceId = formData.get("priceId");

  if (typeof priceId !== "string" || !priceId) {
    return new Response("Missing priceId", { status: 400 });
  }

  const stripe = getStripe();

  // Only allow active recurring prices, so a user can't send any other price.
  const price = await stripe.prices.retrieve(priceId);
  if (!price.active || price.type !== "recurring") {
    return new Response("Invalid price", { status: 400 });
  }

  const customerId = await getOrCreateCustomer(user.id, user.email);

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: customerId,
    client_reference_id: user.id,
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${origin}/protected?checkout=success`,
    cancel_url: `${origin}/protected`,
    integration_identifier: INTEGRATION_IDENTIFIER,
  });

  return NextResponse.redirect(session.url!, 303);
}

async function getOrCreateCustomer(userId: string, email?: string) {
  const admin = createAdminClient();

  const { data: existing } = await admin
    .from("customers")
    .select("stripe_customer_id")
    .eq("user_id", userId)
    .maybeSingle();

  if (existing) {
    return existing.stripe_customer_id as string;
  }

  const customer = await getStripe().customers.create({
    email,
    metadata: { supabase_user_id: userId },
  });

  const { error } = await admin
    .from("customers")
    .insert({ user_id: userId, stripe_customer_id: customer.id });

  if (error) {
    throw error;
  }

  return customer.id;
}
