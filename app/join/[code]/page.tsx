import Link from "next/link";
import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth";
import { getLeagueByCode, getLeagueCategories, getUser } from "@/lib/data";
import { joinAction } from "@/app/actions";
import { APP_NAME } from "@/lib/constants";
import { CategoryChip } from "@/components/CategoryChip";
import { LogoMark } from "@/components/Logo";
import { GoogleButton } from "@/components/GoogleButton";
import { SubmitButton } from "@/components/SubmitButton";

// The link a friend sends on WhatsApp: /join/[invite_code]. Guests sign in with
// Google first (returning to this page), then tap to join.
export const dynamic = "force-dynamic";

// Rich WhatsApp/social preview (the image comes from the co-located opengraph-image).
export async function generateMetadata({ params }: { params: { code: string } }): Promise<Metadata> {
  const league = await getLeagueByCode(params.code);
  if (!league) return { title: APP_NAME };
  const creator = await getUser(league.creator_id);
  const title = `${creator?.display_name ?? "חבר"} מזמין אותך לליגה "${league.name}" 👑`;
  const description = `${APP_NAME} — משחק הניחושים של החבר'ה. חוזים מה יקרה במציאות, צוברים נקודות, ומגלים מי הכי חד. דקה ביום.`;
  return {
    title,
    description,
    openGraph: { title, description, type: "website" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function JoinPage({ params }: { params: { code: string } }) {
  const league = await getLeagueByCode(params.code);
  const user = await getCurrentUser();

  if (!league) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col items-center justify-center gap-4 p-6 text-center">
        <h1 className="text-2xl font-extrabold">הקישור לא תקין</h1>
        <p className="text-muted">ההזמנה הזו פגה או שגויה.</p>
        <Link href="/" className="btn-brand">למסך הראשי</Link>
      </main>
    );
  }

  const creator = await getUser(league.creator_id);
  const cats = await getLeagueCategories(league.id);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-sm flex-col justify-center gap-6 p-6">
      <header className="text-center">
        <div className="mb-4 flex justify-center">
          <LogoMark size={64} />
        </div>
        <p className="text-muted">{creator?.display_name} הזמין אותך לליגה</p>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight">{league.name}</h1>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {cats.map((c) => <CategoryChip key={c.id} name={c.name_he} categoryId={c.id} color={c.color} />)}
        </div>
      </header>

      {user ? (
        <form action={joinAction} className="flex flex-col gap-3">
          <input type="hidden" name="code" value={league.invite_code} />
          <SubmitButton className="btn-brand w-full text-lg" pendingText="מצטרף…">הצטרף לליגה</SubmitButton>
        </form>
      ) : (
        <div className="flex flex-col gap-3">
          <GoogleButton next={`/join/${league.invite_code}`} label="התחבר עם Google והצטרף" />
          <p className="text-center text-xs text-muted">מתחברים פעם אחת, ואז מצטרפים לליגה.</p>
        </div>
      )}

      <p className="text-center text-xs text-muted">{APP_NAME}</p>
    </main>
  );
}
