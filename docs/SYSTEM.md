# סיכום המערכת — אמרתי לכם (amarti-lachem)

מסמך התחלה (onboarding) לכל מי שנכנס לקוד — בני אדם וגם agents. נכון לאלפא הנוכחי.

> **מה זה:** PWA בעברית (RTL), mobile-first. קבוצת חברים פותחת **ליגה**, עונה על
> **שאלת ניחוש יומית**, צוברת נקודות ומטפסת ב**טבלת דירוג**. בנוסף יש **שוק תחזיות**
> (prediction market) עם כסף-משחק בשם "צ׳קלים". **אין כסף אמיתי, בכלל.**

---

## 1. הטכנולוגיה (Stack)

- **Next.js 14** (App Router) · **React 18** · **TypeScript**
- **Tailwind CSS** — עיצוב דרך CSS variables (theming)
- **Supabase** — Postgres + Auth (Google OAuth) + RLS
- **Vercel** — hosting; ה-deploy נעשה דרך ה-CLI (לא מחובר ל-git אוטומטית)
- כמעט בלי תלויות חיצוניות: גרפים, אייקונים ותמונות שיתוף מצוירים ב-SVG / `next/og`.

---

## 2. ארכיטקטורה — איך זה עובד

- כל route הוא **Server Component** כברירת מחדל. רכיב שצריך אינטראקטיביות מסומן `"use client"`.
- **כל** קריאה/כתיבה של נתונים עוברת דרך שכבת הדומיין `lib/data.ts`.
- `lib/data.ts` משתמש ב-**Supabase service-role admin client** (`lib/supabase/admin.ts`)
  שעוקף RLS. בכל request נטען **snapshot** של כל הטבלאות פעם אחת (`getDb()`, עם `React.cache`),
  והפונקציות מסננות מעליו. אם טבלה חסרה — היא מתפרקת ל-מערך ריק במקום לקרוס.
- **מוטציות** (הצבעה, יצירת ליגה, מסחר, איסוף פרסים…) רצות כ-**Server Actions**
  ב-`app/actions.ts`, ומאמתות הרשאות **בצד שרת** (לא סומכים על הקליינט).
- כל לוגיקת התאריכים רצה בשעון **Asia/Jerusalem** (`lib/time.ts`).

```
קריאה:   Browser → page.tsx (Server Component) → lib/data.ts → getDb() snapshot → Supabase
כתיבה:   <form> → Server Action (app/actions.ts) → lib/data.ts → Supabase (RPC/insert) → revalidatePath
```

---

## 3. המסכים (Routes)

| Route | מה זה |
| --- | --- |
| `/login` | נחיתה שיווקית + Google OAuth |
| `/welcome` | onboarding: שם → באנר → ליגה ראשונה |
| `/today` | **המסך הראשי**: השאלה היומית, באנר תוצאות, שאלות פתוחות לפי קטגוריות הליגה, הצבעה |
| `/league/[id]` | דף ליגה: טבלת השבוע + כל הזמנים, גרף מגמה (top-5), חברים, חוקים, הגדרות יוצר |
| `/explore` | "הצטרף": טאב **ליגות פרטיות** (יצירה + קוד הזמנה) וטאב **ליגות ציבוריות** |
| `/create` | יצירת ליגה (בחירת קטגוריות מקובצות בשורות נושאיות) |
| `/profile` | **נתונים** (KPIs + "נתונים מתקדמים"), **משימות**, **תגים** |
| `/market`, `/market/[id]` | שוק התחזיות (LMSR) + דף עומק בסגנון Polymarket (גרף מחיר, חוקים, מחזיקים/סוחרים) |
| `/feedback` | משוב והצעות לאדמין |
| `/admin` | דשבורד ניהול: יצירת/הכרעת/ביטול/מחיקת שאלות, metrics, באן, feedback |
| `/auth/callback` | OAuth callback |
| `/api/cron/tick` | תזמון סטטוסי שאלות (מוגן ב-`CRON_SECRET`) |
| `/card/*`, `/champion-card/*`, `/streak-card/*` | תמונות שיתוף 1080×1080 דרך `next/og` (פונט Heebo עצמי) |

---

## 4. מודל הנתונים (Postgres)

הסכמה המלאה ב-[`supabase/migrations/`](../supabase/migrations) (מריצים לפי הסדר 0001→0009).
הטיפוסים המקבילים ב-`lib/types.ts`.

| טבלה | תפקיד |
| --- | --- |
| `users` | שחקן: `display_name`, avatar, banner, **`coins`** (צ׳קלים), רצף (`current/longest_streak`, freezes), `onboarded`, `banned`, מעקב שינויי-שם |
| `categories` | קטגוריה: `slug`, `name_he`, `color`, `active` |
| `leagues` | ליגה: `name`, `creator_id`, `invite_code`, **`is_public`** |
| `league_categories` | אילו קטגוריות בליגה (M:N) |
| `league_members` | חברות בליגה (+ `prev_rank` עבור ▲/▼) |
| `questions` | שאלה: `text_he`, `category_id`, `options`(jsonb), `opens/closes/resolves_at`, `correct_option_id`, `status` (draft/open/closed/resolved/cancelled), `is_market` |
| `votes` | הצבעה: user/question/league, `option_id`, `is_correct`, `points_awarded` — **unique** לכל user+question+league |
| `market_trades` | לוג **append-only** של עסקאות ה-LMSR. `shares` חתום (+קנייה/−מכירה), `cost` חתום, `fee`. ההחזקות נגזרות מסכימת הלוג |
| `market_bets` | **legacy** (parimutuel) — הוחלף ב-`market_trades` |
| `question_likes` | לייק אחד למשתמש לשאלה |
| `feedback` | הצעות/משוב לאדמין |
| `task_claims` | אילו פרסי משימות נאספו (PK: user+task+period) → איסוף **idempotent** |

**RPCs אטומיים** (Postgres functions): `adjust_coins(user, amount)` ו-
`try_spend_coins(user, amount)` (חיוב מותנה שלא יורד מתחת ל-0) — מונעים מירוצי-תנאי
(overspend race) על היתרה.

**RLS** מופעל על כל הטבלאות. policies מתירים קריאה לחברי ליגה / ליגות ציבוריות;
פעולות-כסף וכתיבות רגישות עוברות דרך ה-service-role בלבד (שעוקף RLS). trigger
`handle_new_user` ממראה כל משתמש Auth חדש ל-`public.users` במצב לא-onboarded.

---

## 5. מערכות המפתח

- **ניקוד** — ניחוש נכון = `POINTS_CORRECT` (10) נק'. אין staking/מכפילים ב-v1.
  הניקוד נקבע ב-`resolveQuestion` (מנקד את כל ההצבעות בבת אחת).
- **רצף יומי (streak)** — הצבעה יומית מעלה רצף; יש "freeze" שמכסה יום שהוחמץ.
  הכל לפי `jlmDateKey` (Asia/Jerusalem). פרס `STREAK_COIN_REWARD` בכל tick.
- **שוק התחזיות (LMSR)** — Hanson's Logarithmic Market Scoring Rule (`lib/lmsr.ts`):
  `C(q)=b·ln(Σ exp(q_i/b))`, מחירים = softmax = הסתברויות, הפסד חסום = `b·ln(n)`.
  פרמטרים ב-`lib/constants.ts`: `LMSR_B=60`, עמלה `TRADE_FEE_RATE=2%`, תקרת מניות
  לעסקה, rate-limiting ו-guardrails למשתמשים חדשים. כסף-משחק "צ׳קלים" (check+שקל),
  כולם מתחילים עם `START_COINS=100`; מניה מנצחת שווה צ׳קל. `buyShares`/`sellShares`
  מחייבים אטומית דרך `try_spend_coins`, וההכרעה קוראת מחדש trades טריים אחרי claim אטומי.
- **משימות ופרסים** — יומיות/שבועיות (`userTasks`), פרס בצ׳קלים, איסוף דרך
  `claimTaskRewards` (idempotent על `task_claims`).
- **תגים/הישגים** — `lib/badges.ts`: ~20 תגים עם predicate; `userAchievements` מעריך.
- **ליגות** — פרטיות (`invite_code`) או ציבוריות (`is_public`). טבלת שבוע + כל הזמנים,
  גרף מגמה, דיוק ממוצע.
- **אדמין + cron** — `/admin` נעול לפי `ADMIN_EMAIL`. ה-cron מקדם סטטוסי שאלות
  (open→closed→resolved) ומוגן ב-`CRON_SECRET`.
- **שיתוף + PWA** — כפתורי שיתוף WhatsApp; תמונות שיתוף דרך `next/og`; manifest +
  service worker; אייקון מיוצר ב-`app/icon.tsx` / `app/apple-icon.tsx`.

---

## 6. מבנה הקבצים

```
app/            routes (page.tsx / route.ts) + actions.ts (כל המוטציות)
lib/            data.ts (דומיין) · lmsr.ts · badges.ts · auth.ts · time.ts
                constants.ts · types.ts · supabase/{admin,server,client}.ts
                banners.ts · avatars.ts · category-groups.ts · category-style.ts
components/      רכיבי UI (RTL)
supabase/migrations/   הסכמה (0001→0009)
scripts/        seed-content.cjs · patch-og.mjs · strip-coin-bg.cjs
public/         fonts (Heebo) · mascot/ · coins/
```

---

## 7. הרצה ו-deploy

מדריך מלא ב-[`README.md`](../README.md). בקצרה:

```bash
npm install                     # מריץ גם את patch-og (תיקון next/og לוינדוס)
cp .env.example .env.local      # למלא את מפתחות Supabase (לא נכנס ל-git!)
# להריץ את ה-migrations ב-Supabase SQL editor לפי הסדר
npm run dev                     # http://localhost:3000
npx vercel --prod               # deploy
```

המפתחות הסודיים (Supabase service-role, CRON_SECRET) **לא** נמצאים ב-git — צריך
לקבל אותם בנפרד מבעל הפרויקט, או להקים פרויקט Supabase משלך לסביבת פיתוח.

---

## 8. איפה כדאי להתחיל לקרוא

1. `README.md` — הקמה.
2. `lib/types.ts` + `supabase/migrations/0001_init.sql` — הטיפוסים והסכמה.
3. **`lib/data.ts`** — שכבת הדומיין, לב המערכת (כל הלוגיקה כאן).
4. `app/today/page.tsx` (המסך הראשי) + `app/actions.ts` (המוטציות).
5. `lib/lmsr.ts` + `app/market/` — השוק.
