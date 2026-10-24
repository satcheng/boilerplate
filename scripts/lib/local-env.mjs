import { readEnv, writeEnv } from "./cli.mjs";

export const LOCAL_ENV_PATH = ".env.local";

export function readLocalEnv() {
  return readEnv(LOCAL_ENV_PATH);
}

/** Writes .env.local with the same layout as .env.example. */
export function writeLocalEnv(env) {
  writeEnv(LOCAL_ENV_PATH, [
    {
      title: "Supabase (local, from `supabase status`)",
      values: {
        NEXT_PUBLIC_SUPABASE_URL: env.NEXT_PUBLIC_SUPABASE_URL,
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
        SUPABASE_SECRET_KEY: env.SUPABASE_SECRET_KEY,
      },
    },
    {
      title: "Stripe (test mode)",
      values: {
        STRIPE_SECRET_KEY: env.STRIPE_SECRET_KEY,
        STRIPE_WEBHOOK_SECRET: env.STRIPE_WEBHOOK_SECRET,
        STRIPE_PRICE_ID: env.STRIPE_PRICE_ID,
      },
    },
  ]);
}
