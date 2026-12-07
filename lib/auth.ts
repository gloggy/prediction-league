import { cache } from "react";
import { createSupabaseServer } from "./supabase/server";
import { createAdminClient } from "./supabase/admin";
import { isAdminEmail } from "./constants";
import type { User } from "./types";

// Real auth, backed by Supabase. The session lives in cookies (managed by
// @supabase/ssr + middleware); getCurrentUser resolves it to the public.users
// profile row. The rest of the app is unchanged — it still asks "who is the
// current user?" through this one function.
//
// React `cache()` dedupes the lookup per request so calling getCurrentUser from
// several components costs one auth check + one row fetch.

export const getCurrentUser = cache(async (): Promise<User | null> => {
  const supabase = createSupabaseServer();
  const { data: { user: authUser } } = await supabase.auth.getUser();
  if (!authUser) return null;

  // Read the profile via the service role: the row is created by a DB trigger at
  // sign-up, and reading it through the admin client avoids any RLS timing edge
  // right after the first login.
  const { data } = await createAdminClient()
    .from("users")
    .select("*")
    .eq("id", authUser.id)
    .maybeSingle();

  return (data as User) ?? null;
});

export function isAdmin(user: User | null): boolean {
  return !!user && isAdminEmail(user.email);
}
