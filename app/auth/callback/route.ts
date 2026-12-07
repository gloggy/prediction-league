import { NextResponse } from "next/server";
import { createSupabaseServer } from "@/lib/supabase/server";

// Where Google/Supabase sends the user back after sign-in. Exchanges the
// one-time code for a session cookie, then routes into the app (which sends
// brand-new accounts to /welcome onboarding).
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  // Only allow a same-origin relative path as the post-login destination —
  // reject "//evil.com", "/\evil.com", or any absolute URL (open-redirect guard).
  const rawNext = searchParams.get("next") ?? "/";
  const next =
    rawNext.startsWith("/") && !rawNext.startsWith("//") && !rawNext.startsWith("/\\")
      ? rawNext
      : "/";

  if (code) {
    const supabase = createSupabaseServer();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  }
  return NextResponse.redirect(`${origin}/login?error=auth`);
}
