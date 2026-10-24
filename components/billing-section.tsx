import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";

// Rendered on the server, so set locale and time zone explicitly instead of
// relying on the server's defaults (en-US, UTC on Vercel).
const formatDate = (value: string) =>
  new Date(value).toLocaleDateString("es-ES", { timeZone: "Europe/Madrid" });

export async function BillingSection() {
  const supabase = await createClient();

  // RLS only returns the current user's subscriptions.
  const { data: subscription } = await supabase
    .from("subscriptions")
    .select("status, current_period_end, cancel_at_period_end, cancel_at")
    .in("status", ["active", "trialing", "past_due"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (subscription) {
    const periodEnd = subscription.current_period_end
      ? formatDate(subscription.current_period_end)
      : null;
    // The portal schedules cancellations with `cancel_at`; older flows use
    // `cancel_at_period_end`.
    const cancelsOn = subscription.cancel_at
      ? formatDate(subscription.cancel_at)
      : subscription.cancel_at_period_end
        ? periodEnd
        : null;

    return (
      <div className="flex flex-col gap-3 items-start">
        <p className="text-sm">
          Status: <span className="font-semibold">{subscription.status}</span>
          {cancelsOn
            ? ` · Cancels on ${cancelsOn}`
            : periodEnd && ` · Renews on ${periodEnd}`}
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
