import { AppShell } from "@/components/AppShell";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import { getUserLeagues } from "@/lib/data";
import { IconHelp, IconBack } from "@/components/icons";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Banned } from "@/components/Banned";
import { Mascot } from "@/components/Mascot";
import { TourLauncher } from "@/components/TourLauncher";

export const dynamic = "force-dynamic";

export default async function HelpPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user!.banned) return <Banned />;

  const leagues = await getUserLeagues(user!.id);
  const leagueId = leagues[0]?.id;

  return (
    <AppShell
      leagueId={leagueId}
      leagues={leagues.map((l) => ({ id: l.id, name: l.name }))}
      currentLeagueId={leagueId}
      userName={user!.display_name}
      userColor={user!.avatar_color}
      userIcon={user!.avatar_icon}
      isAdmin={isAdmin(user)}
    >
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-ink/80 px-4 py-3 backdrop-blur-md lg:rounded-b-card lg:px-6">
        <Link href="/today" aria-label="חזרה" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface-2 text-muted transition-colors hover:border-line-2 hover:text-fg">
          <IconBack className="h-[18px] w-[18px]" />
        </Link>
        <h1 className="text-xl font-extrabold tracking-tight flex items-center gap-2">
          <IconHelp className="h-6 w-6 text-brand" />
          עזרה וחוקי המשחק
        </h1>
      </header>

      <main className="flex flex-col gap-6 p-4 lg:p-6 max-w-2xl mx-auto w-full">
        {/* Replay the mascot product tour (GuidedTour, mounted via AppShell). */}
        <section className="card flex flex-col items-center gap-4 p-5 text-center sm:flex-row sm:p-6 sm:text-start">
          <Mascot pose="point" size={92} fallbackEmoji="🧭" className="shrink-0" />
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-extrabold">רוצים סיור קצר?</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted">
              המדריך שלנו יעבור אתכם על כל המסכים החשובים בחצי דקה — איפה עונים, איפה מתחרים ואיפה סוחרים.
            </p>
          </div>
          <TourLauncher />
        </section>

        <section className="card p-5 sm:p-6 flex flex-col gap-4">
          <h2 className="text-xl font-bold text-brand">איך משחקים?</h2>
          <p className="text-muted leading-relaxed">
            אמרתי לכם הוא משחק תחזיות חברתי. בכל יום עולות שאלות חדשות על אירועים בעולם - פוליטיקה, ספורט, כלכלה ועוד. המטרה שלכם היא לחזות מה יקרה במציאות ולהוכיח לכולם שצדקתם!
          </p>
        </section>

        <section className="card p-5 sm:p-6 flex flex-col gap-4">
          <h2 className="text-xl font-bold text-brand">הליגות והניקוד</h2>
          <ul className="flex flex-col gap-3 list-disc list-inside text-muted">
            <li>ניתן להצטרף לליגות ציבוריות או ליצור ליגה פרטית עם חברים (בוחרים 3–6 תחומי עניין).</li>
            <li>כל ניחוש <span className="font-bold text-fg">נכון</span> מזכה ב-<span className="font-bold text-fg">10 נקודות</span>; ניחוש שגוי — 0. הנקודות מטפסות אתכם בטבלת הליגה.</li>
            <li>הניחוש <span className="font-bold text-fg">ננעל</span> ברגע שהגשתם — אי אפשר לשנות אותו. כל יום שאתם מנחשים שומר על <span className="font-bold text-fg">הרצף</span> 🔥.</li>
          </ul>
        </section>

        <section className="card p-5 sm:p-6 flex flex-col gap-4">
          <h2 className="text-xl font-bold text-brand">צ׳קלים ומשימות</h2>
          <p className="text-muted leading-relaxed">
            <span className="font-bold text-fg">צ׳קלים</span> הם מטבע המשחק (אין להם ערך כספי אמיתי). מרוויחים אותם ממשימות יומיות ושבועיות, משמירה על הרצף, ומהזמנת חברים — ואפשר להמר בהם ב<span className="font-bold text-fg">שוק התחזיות</span>. את הצ׳קלים שהרווחתם אוספים מלשונית <span className="font-bold text-fg">המשימות</span> בפרופיל.
          </p>
        </section>

        <section className="card p-5 sm:p-6 flex flex-col gap-4">
          <h2 className="text-xl font-bold text-brand">שוק התחזיות (בטא)</h2>
          <p className="text-muted leading-relaxed">
            השוק הוא מערכת <span className="font-bold text-fg">נפרדת</span> מהניחושים בליגה. כל שאלה היא שוק: לכל תשובה יש מחיר שהוא <span className="font-bold text-fg">הסיכוי שלה באחוזים</span>. קונים "מניות" בתשובה שמאמינים בה — ואם צדקתם, כל מניה שווה <span className="font-bold text-fg">1 צ׳קל</span>. כאן, בניגוד לניחושים בליגה, אפשר <span className="font-bold text-fg">למכור</span> את המניות בכל רגע עד שהשוק נסגר. הכל בצ׳קלים בלבד.
          </p>
        </section>

        <section className="card p-5 sm:p-6 flex flex-col gap-4 bg-surface-2 border-brand/30">
          <h2 className="text-xl font-bold text-fg">מילון מונחים</h2>
          <div className="flex flex-col gap-3 text-sm">
            <div className="flex flex-col gap-1">
              <strong className="text-brand">נקודות</strong>
              <span className="text-muted">מה שצוברים מניחושים נכונים בליגה (10 לכל ניחוש נכון). קובעות את הדירוג בטבלה.</span>
            </div>
            <div className="flex flex-col gap-1">
              <strong className="text-brand">צ׳קלים</strong>
              <span className="text-muted">מטבע המשחק. מרוויחים ממשימות, רצף והזמנות, ומשתמשים בו בשוק התחזיות. ללא ערך כספי.</span>
            </div>
            <div className="flex flex-col gap-1">
              <strong className="text-brand">רצף</strong>
              <span className="text-muted">מספר הימים הרצופים שבהם ניחשתם לפחות שאלה אחת. שמרו עליו גבוה!</span>
            </div>
            <div className="flex flex-col gap-1">
              <strong className="text-brand">דיוק</strong>
              <span className="text-muted">אחוז התשובות הנכונות מתוך השאלות שכבר הוכרעו.</span>
            </div>
            <div className="flex flex-col gap-1">
              <strong className="text-brand">שאלת דעת קהל 💬</strong>
              <span className="text-muted">סקר כיף שנפתר לפי התשובה שרוב האנשים בחרו. לא נספר לנקודות ולא משפיע על הדירוג.</span>
            </div>
          </div>
        </section>
      </main>
    </AppShell>
  );
}
