import { NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe/server";
import { createClient } from "@/lib/supabase/server";

// Opens the Stripe Customer Portal, where users manage or cancel their plan.
export async function POST(request: Request) {
  const origin = new URL(request.url).origin;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.redirect(`${origin}/auth/login`, 303);
  }

  // RLS only returns the current user's row.
  const { data: customer } = await supabase
    .from("customers")
    .select("stripe_customer_id")
    .maybeSingle();

  if (!customer) {
    return NextResponse.redirect(`${origin}/protected`, 303);
  }

  const session = await getStripe().billingPortal.sessions.create({
    customer: customer.stripe_customer_id,
    return_url: `${origin}/protected`,
  });

  return NextResponse.redirect(session.url, 303);
}
