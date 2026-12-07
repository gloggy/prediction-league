import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getCategories, getPublicLeagues } from "@/lib/data";
import { CreateLeagueForm } from "@/components/CreateLeagueForm";
import { LogoMark } from "@/components/Logo";
import { IconCompass } from "@/components/icons";

// Reached when a logged-in user has no league (or taps "create new league").
// A focused, vertically-centered card so it feels intentional on desktop too.
export const dynamic = "force-dynamic";

const CREATE_ERR: Record<string, string> = {
  cats: "בחרו בין 3 ל-6 קטגוריות לליגה.",
  name: "תנו שם לליגה (לפחות 2 תווים).",
};

export default async function CreatePage({ searchParams }: { searchParams: { err?: string; first?: string } }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const categories = await getCategories();
  const publicLeagues = await getPublicLeagues();

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-xl flex-col justify-center gap-5 p-5 sm:p-6">
      <header className="flex items-center gap-3">
        <LogoMark size={42} />
        <div>
          <h1 className="text-2xl font-extrabold lg:text-3xl">צרו ליגה חדשה</h1>
          <p className="text-sm text-muted">תנו שם, בחרו קטגוריות — וקבלו קישור הזמנה לחבר׳ה.</p>
        </div>
      </header>

      {searchParams.first && (
        <div className="rounded-card bg-surface-2 p-3 text-center text-sm text-muted">
          כדי לשחק צריך ליגה 🏆 — צרו אחת לחבר׳ה, או הצטרפו לליגה ציבורית קיימת למטה.
        </div>
      )}

      {searchParams.err && (
        <div className="animate-pop-in rounded-card border border-wrong/30 bg-wrong/10 p-3 text-center text-sm font-bold text-wrong">
          {CREATE_ERR[searchParams.err] ?? "לא ניתן ליצור את הליגה — בדקו את הפרטים."}
        </div>
      )}

      <CreateLeagueForm categories={categories} />

      {publicLeagues.length > 0 && (
        <Link
          href="/explore"
          className="flex items-center justify-between gap-2 rounded-card border border-line bg-surface p-4 text-sm font-bold text-fg transition-colors hover:border-line-2"
        >
          <span className="flex items-center gap-2">
            <IconCompass className="h-5 w-5 text-brand" />
            או הצטרפו לליגה ציבורית — {publicLeagues.map((l) => l.name).join(" · ")}
          </span>
          <span className="text-muted">›</span>
        </Link>
      )}
    </main>
  );
}
