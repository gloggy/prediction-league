import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import { getPublicLeagues, getLeagueMembers, getLeagueCategories } from "@/lib/data";
import type { Category } from "@/lib/types";
import { welcomeNameAction, joinPublicLeagueAction } from "@/app/actions";
import { DEFAULT_BANNER } from "@/lib/banners";
import { NAME_MIN_LEN, NAME_MAX_LEN } from "@/lib/constants";
import { Mascot } from "@/components/Mascot";
import { CategoryChip } from "@/components/CategoryChip";
import { OnboardLookPicker } from "@/components/OnboardBannerPicker";
import { SubmitButton } from "@/components/SubmitButton";
import { IconUsers, IconPlus } from "@/components/icons";

// New-user onboarding after "Continue with Google": nickname → banner → league.
// A fresh Google account stays here (onboarded === false) until it joins/creates
// a league, which completes onboarding.
export const dynamic = "force-dynamic";

export default async function WelcomePage({ searchParams }: { searchParams: { step?: string } }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (isAdmin(user)) redirect("/admin");
  if (user!.onboarded !== false) redirect("/today");

  const step =
    searchParams.step === "banner" ? "banner" : searchParams.step === "league" ? "league" : "nickname";
  const stepNum = step === "nickname" ? 1 : step === "banner" ? 2 : 3;

  // League-step data, resolved up front.
  const leagueViews: { id: string; name: string; members: number; cats: Category[] }[] =
    step === "league"
      ? await Promise.all((await getPublicLeagues()).map(async (l) => ({
          id: l.id,
          name: l.name,
          members: (await getLeagueMembers(l.id)).length,
          cats: await getLeagueCategories(l.id),
        })))
      : [];

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center p-6">
      <div className="w-full max-w-md animate-fade-up">
        <header className="mb-6 text-center">
          <div className="mb-3 flex justify-center"><Mascot pose="wave" size={112} float fallbackEmoji="👋" /></div>
          <div className="flex justify-center gap-1.5">
            {[1, 2, 3].map((n) => (
              <span key={n} className={`h-1.5 w-8 rounded-full ${n <= stepNum ? "bg-brand" : "bg-line-2"}`} />
            ))}
          </div>
        </header>

        {step === "nickname" && (
          <div className="card p-6">
            <h1 className="text-2xl font-extrabold">ברוכים הבאים! 👋</h1>
            <p className="mt-1 text-muted">איך לקרוא לכם בליגות?</p>
            <form action={welcomeNameAction} className="mt-5 flex flex-col gap-3">
              <input
                className="input text-center text-lg"
                name="name"
                placeholder="הכינוי שלכם"
                defaultValue={user!.display_name}
                maxLength={NAME_MAX_LEN}
                minLength={NAME_MIN_LEN}
                required
                autoFocus
              />
              <SubmitButton className="btn-brand btn-lg w-full" pendingText="ממשיך…">המשך</SubmitButton>
            </form>
          </div>
        )}

        {step === "banner" && (
          <div className="card p-6">
            <h1 className="text-2xl font-extrabold">בחרו את המראה שלכם 🎨</h1>
            <p className="mt-1 text-muted">לוגו ובאנר — תמיד אפשר לשנות אחר כך.</p>
            <div className="mt-5">
              <OnboardLookPicker
                name={user!.display_name}
                color={user!.avatar_color}
                initialBanner={user!.banner ?? DEFAULT_BANNER}
                initialIcon={user!.avatar_icon}
              />
            </div>
          </div>
        )}

        {step === "league" && (
          <div className="card p-6">
            <h1 className="text-2xl font-extrabold">הצטרפו לליגה 🏆</h1>
            <p className="mt-1 text-muted">בחרו ליגה ציבורית כדי להתחיל מיד — או צרו ליגה משלכם.</p>
            <div className="mt-5 flex flex-col gap-3">
              {leagueViews.map(({ id, name, members, cats }) => {
                const l = { id, name };
                return (
                  <form
                    key={l.id}
                    action={joinPublicLeagueAction}
                    className="rounded-card border border-line bg-surface-2 p-3"
                  >
                    <input type="hidden" name="leagueId" value={l.id} />
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold">{l.name}</span>
                          <span className="chip"><IconUsers className="h-3.5 w-3.5" /> {members}</span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {cats.map((c) => <CategoryChip key={c.id} name={c.name_he} categoryId={c.id} color={c.color} />)}
                        </div>
                      </div>
                      <button type="submit" className="btn-brand btn-sm shrink-0">הצטרף</button>
                    </div>
                  </form>
                );
              })}
              <Link
                href="/create"
                className="flex items-center justify-center gap-2 rounded-card border border-dashed border-line-2 p-3 text-sm font-bold text-muted transition-colors hover:border-brand/40 hover:text-fg"
              >
                <IconPlus className="h-4 w-4" /> צרו ליגה פרטית משלכם
              </Link>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
