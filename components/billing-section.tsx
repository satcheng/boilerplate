import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";

export async function BillingSection() {
  const supabase = await createClient();

  // RLS only returns the current user's subscriptions.
  const { data: subscription } = await supabase
    .from("subscriptions")
    .select("status, current_period_end, cancel_at_period_end")
    .in("status", ["active", "trialing", "past_due"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (subscription) {
    const periodEnd = subscription.current_period_end
      ? new Date(subscription.current_period_end).toLocaleDateString()
      : null;

    return (
      <div className="flex flex-col gap-3 items-start">
        <p className="text-sm">
          Status: <span className="font-semibold">{subscription.status}</span>
          {periodEnd &&
            (subscription.cancel_at_period_end
              ? ` · Cancels on ${periodEnd}`
              : ` · Renews on ${periodEnd}`)}
        </p>
        <form action="/api/portal" method="POST">
          <Button type="submit" variant="outline">
            Manage subscription
          </Button>
        </form>
      </div>
    );
  }

  const priceId = process.env.STRIPE_PRICE_ID;

  if (!priceId) {
    return (
      <p className="text-sm text-muted-foreground">
        Set STRIPE_PRICE_ID in .env.local to enable subscriptions.
      </p>
    );
  }

  return (
    <form action="/api/checkout" method="POST">
      <input type="hidden" name="priceId" value={priceId} />
      <Button type="submit">Subscribe</Button>
    </form>
  );
}
