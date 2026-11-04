import "server-only";

import { createClient } from "@supabase/supabase-js";

/**
 * Bypasses Row Level Security. Only use it on the server, in code that does
 * not run on behalf of a user (e.g. Stripe webhooks). Never import it from a
 * Client Component.
 */
export function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SECRET_KEY!,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    },
  );
}
