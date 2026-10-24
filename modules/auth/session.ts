import { createClient } from "@/lib/supabase/server";

/** The signed-in user for the current request, or null. Server only. */
export async function getCurrentUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return user;
}
