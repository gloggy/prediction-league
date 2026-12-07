import { redirect } from "next/navigation";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import { getUserLeagues } from "@/lib/data";
import { APP_NAME } from "@/lib/constants";
import { LogoMark } from "@/components/Logo";
import { GoogleButton } from "@/components/GoogleButton";
import { AppPreview } from "@/components/AppPreview";
import { Mascot } from "@/components/Mascot";

// Landing + sign-in: a full scrolling marketing page (hero → how-it-works →
// features → trust bar → final CTA). "Continue with Google" runs real OAuth; the
// callback routes new accounts into onboarding and returning players to their league.
export const dynamic = "force-dynamic";

const STEPS = [
  { n: 1, title: "מתחברים", text: "כניסה מהירה עם Google — בלי סיסמאות, בלי טפסים." },
  { n: 2, title: "פותחים או מצטרפים לליגה", text: "צרו ליגה ושלחו קוד לחבר׳ה, או היכנסו עם קוד שקיבלתם." },
  { n: 3, title: "מנחשים וצוברים", text: "עונים על תחזיות יומיות ושבועיות, צוברים נקודות וצ׳קלים, ומטפסים בטבלה." },
];

const FEATURES = [
  { emoji: "🎯", title: "שאלות יומיות ושבועיות", text: "תחזיות טריות בכל יום — מספורט וכלכלה ועד חדשות, בידור וריאליטי." },
  { emoji: "🏆", title: "ליגה עם החבר׳ה", text: "ליגה פרטית מול מי שאתם מכירים, או ליגה ציבורית מול כולם." },
  { emoji: "🪙", title: "צ׳קלים, רצף ופרסים", text: "ניחוש נכון מזכה בנקודות; משימות ורצף יומי 🔥 מזכים בצ׳קלים, מטבע המשחק." },
  { emoji: "🏅", title: "תגים והישגים", text: "פותחים תגים ככל שמשחקים — ורואים מי הכי חד בחבורה." },
  { emoji: "📈", title: "שוק תחזיות (בטא)", text: "קונים ומוכרים מניות על תוצאות — מניה מנצחת שווה צ׳קל. בלי כסף אמיתי." },
];

const TRUST = [
  { emoji: "🔒", title: "פרטי", text: "רק מי שהזמנתם רואה את הליגה." },
  { emoji: "🆓", title: "חינם לגמרי", text: "כל הפיצ׳רים — ללא עלות." },
  { emoji: "👥", title: "חברים אמיתיים", text: "תחרות כיפית, לא מול זרים." },
];

export default async function LoginPage({ searchParams }: { searchParams: { error?: string } }) {
  const user = await getCurrentUser();
  if (user) {
    if (isAdmin(user)) redirect("/admin");
    if (user.onboarded === false) redirect("/welcome");
    redirect((await getUserLeagues(user.id)).length > 0 ? "/today" : "/create");
  }

  return (
    <main className="relative overflow-hidden">
      {/* Ambient glows */}
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -top-40 right-[-12%] h-[42rem] w-[42rem] rounded-full bg-brand/10 blur-3xl" />
        <div className="absolute top-[30%] left-[-12%] h-[36rem] w-[36rem] rounded-full bg-info/10 blur-3xl" />
      </div>

      {/* HERO */}
      <section className="mx-auto grid min-h-dvh max-w-6xl content-center items-center gap-12 px-6 py-16 lg:grid-cols-2 lg:gap-10">
        <div className="flex flex-col items-center text-center lg:items-start lg:text-right">
          <div className="animate-fade-up-1 flex items-center gap-3">
            <LogoMark size={48} />
            <span className="text-2xl font-extrabold tracking-tight">{APP_NAME}</span>
          </div>

          <h1 className="animate-fade-up-1 mt-7 text-4xl font-extrabold leading-[1.1] tracking-tight sm:text-5xl">
            מי באמת מבין
            <br />
            הכי טוב בחבורה?
            <br />
            <span className="text-brand">בואו נגלה.</span>
          </h1>

          <p className="animate-fade-up-2 mt-5 max-w-md text-lg text-muted">
            ליגת הניחושים של החבר׳ה. רק תחליט — ושגר תחזית, צבור נקודות,
            וטפס לראש הטבלה. 🎯
          </p>

          <div className="animate-fade-up-2 mt-5 flex flex-wrap justify-center gap-2 lg:justify-start">
            {["⚽ ספורט", "🗳️ פוליטיקה", "📈 כלכלה", "🎬 בידור", "🏆 מונדיאל", "📰 חדשות"].map((t) => (
              <span key={t} className="rounded-full border border-line bg-surface/60 px-3 py-1.5 text-sm font-bold text-muted">{t}</span>
            ))}
          </div>

          <div className="animate-fade-up-3 mt-8 flex w-full max-w-sm flex-col gap-3 sm:flex-row">
            <div className="flex-1">
              <GoogleButton next="/" />
            </div>
            <a href="#how" className="btn-ghost btn-lg shrink-0">איך זה עובד?</a>
          </div>
          {searchParams.error === "auth" && (
            <p className="mt-3 text-sm font-bold text-wrong">ההתחברות נכשלה — נסו שוב.</p>
          )}
          <p className="animate-fade-up-3 mt-3 text-xs text-muted">
            מתחברים פעם אחת עם Google — לא מפרסמים כלום בשמכם.
          </p>
        </div>

        <div className="animate-fade-up-2">
          <AppPreview />
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section id="how" className="mx-auto max-w-5xl scroll-mt-6 px-6 py-16">
        <h2 className="text-center text-3xl font-extrabold tracking-tight">איך זה עובד?</h2>
        <p className="mx-auto mt-2 max-w-md text-center text-muted">שלושה צעדים וזה רץ.</p>
        <div className="mt-10 grid gap-5 sm:grid-cols-3">
          {STEPS.map((s) => (
            <div key={s.n} className="card p-6 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-gradient text-xl font-extrabold text-[#0A0E1F]">
                {s.n}
              </div>
              <h3 className="mt-4 text-lg font-extrabold">{s.title}</h3>
              <p className="mt-1.5 text-sm text-muted">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* FEATURES */}
      <section className="mx-auto max-w-5xl px-6 py-16">
        <h2 className="text-center text-3xl font-extrabold tracking-tight">מה מקבלים</h2>
        <div className="mt-10 grid gap-5 sm:grid-cols-2">
          {FEATURES.map((f) => (
            <div key={f.title} className="card card-hover flex items-start gap-4 p-5">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand/10 text-2xl ring-1 ring-brand/20">
                {f.emoji}
              </span>
              <div>
                <h3 className="text-lg font-extrabold">{f.title}</h3>
                <p className="mt-1 text-sm text-muted">{f.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* TRUST BAR */}
      <section className="mx-auto max-w-5xl px-6 py-8">
        <div className="grid gap-3 sm:grid-cols-3">
          {TRUST.map((t) => (
            <div key={t.title} className="flex items-center gap-3 rounded-card border border-line bg-surface/60 p-4">
              <span className="text-2xl" aria-hidden>{t.emoji}</span>
              <div>
                <p className="font-extrabold leading-tight">{t.title}</p>
                <p className="text-xs text-muted">{t.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="mx-auto max-w-3xl px-6 pb-20 pt-10 text-center">
        <div className="card relative overflow-hidden p-8 lg:p-12">
          <div aria-hidden className="pointer-events-none absolute -top-24 right-1/2 h-64 w-64 translate-x-1/2 rounded-full bg-brand/15 blur-3xl" />
          <div className="relative">
            <div className="mb-2 flex justify-center">
              <Mascot pose="point" size={150} float fallbackEmoji="🎯" />
            </div>
            <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">מוכנים לגלות מי באמת מבין?</h2>
            <p className="mx-auto mt-2 max-w-sm text-muted">הצטרפו עכשיו, הקימו ליגה — ותראו לחבר׳ה מי הבוס.</p>
            <div className="mx-auto mt-6 max-w-xs"><GoogleButton next="/" /></div>
          </div>
        </div>
      </section>
    </main>
  );
}
