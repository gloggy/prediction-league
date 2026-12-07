# Ship "אמרתי לכם" — Supabase + Google + Vercel

This turns the local mock into a real app with a shareable URL. The steps marked
**[you]** need your accounts/dashboards; the rest is code I handle. Do the
**[you]** steps and send me the five values at the bottom — then I wire the app
to Supabase, make every screen async, and we deploy.

---

## 1. Supabase project  **[you]**

1. Go to https://supabase.com → **New project**. Pick a name, a strong DB
   password, and the region closest to your friends (e.g. `eu-central-1`).
2. When it's ready, open **Project Settings → API** and copy:
   - **Project URL** → `NEXT_PUBLIC_SUPABASE_URL`
   - **anon public** key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - **service_role** key → `SUPABASE_SERVICE_ROLE_KEY`  ⚠️ secret — server only, never in the browser.
3. Open **SQL Editor → New query**, paste **all** of
   `supabase/migrations/0001_init.sql`, and **Run**. This creates every table,
   the RLS policies, the new-user trigger, and the 10 categories.

## 2. Google sign-in  **[you]**

1. https://console.cloud.google.com → create/select a project.
2. **APIs & Services → OAuth consent screen**: User type **External**, fill the
   app name + your email, scopes = **email, profile, openid** only (these need
   no Google verification and have no user cap), then **Publish to production**.
3. **APIs & Services → Credentials → Create credentials → OAuth client ID** →
   *Web application*.
   - **Authorized redirect URI**: in Supabase go to **Authentication →
     Providers → Google**; copy the **callback URL** shown there and paste it
     here.
4. Copy the **Client ID** + **Client secret**, paste them into Supabase
   **Authentication → Providers → Google**, toggle it **on**, Save.
5. In Supabase **Authentication → URL Configuration**, set the **Site URL** to
   your Vercel URL (you'll get it in step 3; you can update this after).

## 3. Vercel hosting  **[you + me]**

1. https://vercel.com → **Add New → Project** → import this repo (push it to
   GitHub first, or use the `vercel` CLI).
2. **Environment Variables** — add the five below.
3. Deploy. You'll get a `https://<name>.vercel.app` URL — that's the link you
   send friends. Put it back into Supabase **Site URL** + the Google redirect if
   it changed.

## 4. Environment variables

| Name | Where | Secret? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase API settings | no |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase API settings | no |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase API settings | **yes** |
| `ADMIN_EMAIL` | your Google email (gets `/admin`) | no |
| `CRON_SECRET` | any long random string (protects the cron) | **yes** |

Locally these live in `.env.local` (gitignored); in prod they go in Vercel.

## 5. After it's live

- Sign in once with your **ADMIN_EMAIL** Google account → you get `/admin`.
- In `/admin` create the **public leagues** (המונדיאל / ביטחון וגיאופוליטיקה /
  כלכלה) and the first few days of questions. (These are content, not schema —
  prod starts with no leagues/questions.)
- A Vercel **cron** (hourly) flips questions draft→open→closed automatically;
  you resolve them in `/admin`.

---

## What I do once you send the five values

- Add `@supabase/ssr` + `@supabase/supabase-js`; create the server/browser/
  service-role clients, `middleware.ts`, and the `/auth/callback` route.
- Swap mock auth → real Google session; the login button becomes real OAuth.
- Rewrite the data layer (`lib/data.ts`) against Supabase — same function names,
  now async — and make the screens `await` them. Admin/market writes use the
  service-role client; everything else is RLS-scoped to the signed-in user.
- Add the hourly cron route + `vercel.json`.
- We test the full loop on the live `vercel.app` URL (sign in on two devices →
  create/join league → vote → resolve → leaderboard → market).
