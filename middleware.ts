import { type NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";

// Keeps the Supabase auth session fresh on every navigation (refreshes the
// cookie). Required for server components to see the logged-in user reliably.
export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(list) {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  await supabase.auth.getUser();

  // Remember the last league the user looked at, so returning to /today reopens
  // it (read back in app/today/page.tsx). Captured both from a league page and
  // from an explicit /today?league= switch.
  const { pathname, searchParams } = request.nextUrl;
  const leagueMatch = pathname.match(/^\/league\/([^/]+)\/?$/);
  const lastLeague = leagueMatch
    ? decodeURIComponent(leagueMatch[1])
    : pathname === "/today"
    ? searchParams.get("league")
    : null;
  if (lastLeague) {
    response.cookies.set("amarti_last_league", lastLeague, {
      path: "/",
      maxAge: 60 * 60 * 24 * 180, // ~6 months
      sameSite: "lax",
    });
  }

  return response;
}

export const config = {
  // Run on everything except static assets.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|woff2?|ico)$).*)"],
};
