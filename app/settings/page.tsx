import { redirect } from "next/navigation";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import { getUserLeagues } from "@/lib/data";
import { AppShell } from "@/components/AppShell";
import { Banned } from "@/components/Banned";
import { ThemeToggle } from "@/components/ThemeToggle";
import { logout } from "@/app/actions";
import { IconLogout, IconBack } from "@/components/icons";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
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
        <Link href="/profile" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface-2 text-muted transition-colors hover:border-line-2 hover:text-fg">
          <IconBack className="h-[18px] w-[18px]" />
        </Link>
        <h1 className="text-xl font-extrabold tracking-tight">הגדרות</h1>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-col gap-4 p-4 lg:p-6">
        <section className="card flex flex-col p-2">
          <Link href="/profile" className="nav-link w-full">
            <span className="w-[22px] shrink-0 text-center text-lg">👤</span>
            <span className="sb-text">הפרופיל שלי</span>
          </Link>
          <Link href="/help" className="nav-link w-full">
            <span className="w-[22px] shrink-0 text-center text-lg">📖</span>
            <span className="sb-text">עזרה וחוקי המשחק</span>
          </Link>
          <Link href="/feedback" className="nav-link w-full">
            <span className="w-[22px] shrink-0 text-center text-lg">💬</span>
            <span className="sb-text">משוב והצעות</span>
          </Link>
          <div className="mx-2 my-1 h-px bg-line/50" />
          <div className="py-2">
            <ThemeToggle />
          </div>
          <div className="mx-2 my-1 h-px bg-line/50" />
          <div className="py-2">
            <form action={logout}>
              <button
                type="submit"
                className="nav-link w-full text-wrong hover:bg-wrong/10"
              >
                <IconLogout className="h-[22px] w-[22px] shrink-0" />
                <span className="sb-text">התנתק מהמערכת</span>
              </button>
            </form>
          </div>
        </section>
      </main>
    </AppShell>
  );
}
