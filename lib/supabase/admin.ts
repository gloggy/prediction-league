import { createClient } from "@supabase/supabase-js";

// Service-role client — bypasses Row Level Security. SERVER ONLY. Used for the
// full-dataset load and for admin/market writes. Never import in client code.
export function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        // Opt every read out of Next.js's default fetch Data Cache. supabase-js
        // issues GET requests for .select(), and Next caches GETs by default —
        // which would freeze the dataset at whatever it was when the cache warmed
        // (so a newly-created league/vote/member stays invisible until redeploy).
        // This is the app's live data source, so reads must always be fresh.
        fetch: (input: RequestInfo | URL, init?: RequestInit) =>
          fetch(input, { ...init, cache: "no-store" }),
      },
    },
  );
}
