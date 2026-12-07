import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

// Reads the signed-in user's session from cookies (RLS-scoped). Use in server
// components / actions / route handlers to know who is logged in.
export function createSupabaseServer() {
  const store = cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return store.getAll();
        },
        setAll(list) {
          // Allowed in actions/route handlers; a no-op (caught) during render.
          try {
            list.forEach(({ name, value, options }) => store.set(name, value, options));
          } catch {}
        },
      },
    },
  );
}
