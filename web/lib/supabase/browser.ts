import { createBrowserClient } from "@supabase/ssr";

// Browser client. Uses only the public anon key; row access is enforced by the database functions.
export function createSupabaseBrowserClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
