import { redirect } from "next/navigation";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import { getUserLeagues } from "@/lib/data";
import { submitFeedbackAction } from "@/app/actions";
import { AppShell } from "@/components/AppShell";
import { SubmitButton } from "@/components/SubmitButton";
import { Mascot } from "@/components/Mascot";

// Where users send suggestions / bug reports to the admin. Stored in `feedback`
// (see migration 0006) and reviewed in the admin "משוב" tab.
export const dynamic = "force-dynamic";

export default async function FeedbackPage({ searchParams }: { searchParams: { sent?: string; err?: string } }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const leagues = await getUserLeagues(user!.id);

  return (
    <AppShell
      leagueId={leagues[0]?.id}
      leagues={leagues.map((l) => ({ id: l.id, name: l.name }))}
      userName={user!.display_name}
      userColor={user!.avatar_color}
      userIcon={user!.avatar_icon}
      isAdmin={isAdmin(user)}
    >
      <main className="mx-auto flex w-full max-w-xl flex-col gap-5 p-4 lg:p-6">
        <header className="text-center">
          <div className="mb-2 flex justify-center"><Mascot pose="wave" size={92} float fallbackEmoji="💬" /></div>
          <h1 className="text-2xl font-extrabold lg:text-3xl">משוב והצעות</h1>
          <p className="mt-1 text-sm text-muted">
            רעיון לשיפור? באג? נושא שבא לכם שנוסיף? ספרו לנו — קוראים כל הודעה.
          </p>
        </header>

        {searchParams.sent && (
          <div className="animate-pop-in rounded-card border border-correct/30 bg-correct/10 p-3 text-center text-sm font-bold text-correct">
            תודה! המשוב נשלח 🙏
          </div>
        )}
        {searchParams.err && (
          <div className="rounded-card border border-wrong/30 bg-wrong/10 p-3 text-center text-sm font-bold text-wrong">
            ההודעה קצרה מדי — כתבו עוד קצת ונסו שוב.
          </div>
        )}

        <form action={submitFeedbackAction} className="card flex flex-col gap-3 p-5">
          <label className="label" htmlFor="fb">ההודעה שלכם</label>
          <textarea
            id="fb"
            name="message"
            className="input min-h-36"
            placeholder="כתבו כאן רעיונות, באגים, או כל דבר שבא לכם לשתף…"
            maxLength={2000}
            minLength={3}
            required
          />
          <SubmitButton className="btn-brand w-full" pendingText="שולח…">שליחה</SubmitButton>
          <p className="text-center text-xs text-faint">ההודעה נשלחת למנהל המשחק בלבד.</p>
        </form>
      </main>
    </AppShell>
  );
}
