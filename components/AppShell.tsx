"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { logout } from "@/app/actions";
import { APP_NAME } from "@/lib/constants";
import { buildNav, type NavItem } from "./nav-items";
import { NavIcon, IconLogout, IconBack, IconSettings, IconHelp } from "./icons";
import { Avatar } from "./Avatar";
import { LogoMark } from "./Logo";
import { WelcomeModal } from "./WelcomeModal";

// The responsive app frame for every signed-in screen. On desktop it's a real
// product layout — a sidebar (right side, RTL) + a wide content area that fills
// the screen. The sidebar collapses to a slim icon rail (the ‹ button); the
// choice persists via a `.sidebar-collapsed` class on <html> set before paint
// (see app/layout.tsx), so there's no flash and it survives navigation. On
// phones it's the familiar bottom tab bar.
export function AppShell({
  children,
  leagueId,
  leagues = [],
  currentLeagueId,
  userName,
  userColor,
  userIcon,
  isAdmin = false,
}: {
  children: React.ReactNode;
  leagueId?: string;
  leagues?: { id: string; name: string }[];
  currentLeagueId?: string;
  userName: string;
  userColor: string;
  userIcon?: string;
  isAdmin?: boolean;
}) {
  const path = usePathname();
  const [leaguesOpen, setLeaguesOpen] = useState(true);
  const nav = buildNav(leagueId, isAdmin);

  // Toggle the slim/expanded sidebar and remember the choice. Visual state is
  // driven by the <html> class (CSS), so no React state / no flash.
  const toggleSidebar = () => {
    const collapsed = document.documentElement.classList.toggle("sidebar-collapsed");
    try {
      localStorage.setItem("amarti-sidebar", collapsed ? "closed" : "open");
    } catch {}
  };

  // ----- Mobile bottom bar (ניחושים centered + raised) -----------------------
  const navById = (id: string) => nav.find((n) => n.id === id);

  const regularTab = (item?: NavItem) => {
    if (!item) return null;
    const active = item.match(path);
    return (
      <Link
        key={item.id}
        href={item.href}
        prefetch
        data-tour={item.id}
        className={`group flex flex-1 flex-col items-center gap-0.5 pb-2.5 pt-1.5 text-[11px] font-bold transition-colors ${
          active ? "text-brand" : "text-muted"
        }`}
      >
        {/* Active tab = a soft brand pill behind the icon (the Material/big-app
            pattern); inactive taps get a quick neutral press tint. */}
        <span
          className={`relative flex h-8 w-14 items-center justify-center rounded-full transition-colors duration-200 ${
            active ? "bg-brand/10" : "group-active:bg-surface-2"
          }`}
        >
          <NavIcon name={item.icon} className="h-6 w-6" />
          {item.badge && (
            <span className="absolute -top-1 end-0 rounded-full bg-brand px-1 text-[8px] font-extrabold text-[#0A0E1F]">
              {item.badge}
            </span>
          )}
        </span>
        {item.label}
      </Link>
    );
  };

  const today = navById("today");
  const centerTab = today ? (
    <Link
      key="today"
      href={today.href}
      prefetch
      aria-label={today.label}
      data-tour="today"
      className="flex flex-1 flex-col items-center gap-1 py-2.5 text-[11px] font-extrabold text-brand"
    >
      <span className="-mt-7 flex h-14 w-14 items-center justify-center rounded-full bg-brand-gradient text-[#0A0E1F] shadow-glow ring-4 ring-ink">
        <NavIcon name={today.icon} className="h-7 w-7" />
      </span>
      {today.label}
    </Link>
  ) : null;

  const profileTab = (
    <Link
      key="profile"
      href="/profile"
      prefetch
      data-tour="profile"
      className={`group flex flex-1 flex-col items-center gap-0.5 pb-2.5 pt-1.5 text-[11px] font-bold transition-colors ${
        path === "/profile" ? "text-brand" : "text-muted"
      }`}
    >
      <span
        className={`flex h-8 w-14 items-center justify-center rounded-full transition-colors duration-200 ${
          path === "/profile" ? "bg-brand/10" : "group-active:bg-surface-2"
        }`}
      >
        <span className={`rounded-full ${path === "/profile" ? "ring-2 ring-brand" : ""}`}>
          <Avatar name={userName} color={userColor} icon={userIcon} size={24} />
        </span>
      </span>
      פרופיל
    </Link>
  );

  const adminTab = navById("admin");
  const mobileTabs = (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-ink/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-10px_30px_-18px_rgba(0,0,0,0.6)] backdrop-blur lg:hidden">
      <div className="mx-auto flex max-w-md items-end justify-around px-1">
        {regularTab(navById("explore"))}
        {regularTab(navById("league"))}
        {centerTab}
        {regularTab(navById("market"))}
        {profileTab}
        {adminTab && regularTab(adminTab)}
      </div>
    </nav>
  );

  return (
    <div className="min-h-dvh lg:flex">
      <WelcomeModal />
      {/* Desktop sidebar (right side in RTL) */}
      <aside className="app-sidebar sticky top-0 hidden h-dvh w-[14.5rem] shrink-0 flex-col border-l border-line bg-surface/40 px-3 py-5 backdrop-blur lg:flex">
        <div className="sb-head mb-7 flex items-center justify-between gap-2 px-1">
          <Link href="/today" className="flex items-center gap-2.5 px-1" title={APP_NAME}>
            <LogoMark size={30} />
            <span className="sb-text text-lg font-extrabold tracking-tight">{APP_NAME}</span>
          </Link>
          <div className="sb-row flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleSidebar}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-surface-2 text-muted transition-colors hover:border-line-2 hover:text-fg"
              title="הסתר / הצג תפריט"
              aria-label="הסתר או הצג את התפריט"
            >
              <IconBack className="sb-toggle-icon h-[18px] w-[18px]" />
            </button>
          </div>
        </div>

        <nav className="flex flex-col gap-1">
          {nav.map((it) => (
            <Link
              key={it.label}
              href={it.href}
              prefetch
              title={it.label}
              data-tour={it.id}
              className={`nav-link ${it.match(path) ? "nav-link-active" : ""}`}
            >
              <NavIcon name={it.icon} className="h-[22px] w-[22px] shrink-0" />
              <span className="sb-text">{it.label}</span>
              {it.badge && (
                <span className="sb-text ms-auto rounded-full bg-brand/15 px-1.5 py-0.5 text-[10px] font-extrabold text-brand">
                  {it.badge}
                </span>
              )}
            </Link>
          ))}
        </nav>

        {leagues.length > 1 && (
          <div className="sb-text mt-6">
            <button
              type="button"
              onClick={() => setLeaguesOpen((v) => !v)}
              className="mb-2 flex w-full items-center justify-between gap-2 px-3 text-muted transition-colors hover:text-fg"
              aria-expanded={leaguesOpen}
            >
              <span className="eyebrow">הליגות שלי</span>
              <svg className={`h-3.5 w-3.5 transition-transform ${leaguesOpen ? "" : "-rotate-90"}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m6 9 6 6 6-6" /></svg>
            </button>
            {leaguesOpen && (
            <div className="flex flex-col gap-0.5">
              {leagues.map((l) => {
                const active = l.id === currentLeagueId;
                return (
                  <Link
                    key={l.id}
                    href={`/today?league=${l.id}`}
                    className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-bold transition-colors ${
                      active ? "bg-surface-2 text-fg" : "text-muted hover:bg-surface-2/60 hover:text-fg"
                    }`}
                  >
                    <span className={`h-2 w-2 shrink-0 rounded-full ${active ? "bg-brand" : "bg-line-2"}`} />
                    <span className="truncate">{l.name}</span>
                  </Link>
                );
              })}
            </div>
            )}
          </div>
        )}

        <div className="mt-auto border-t border-line pt-3">
          <div className="flex items-center gap-1 mb-1">
            <Link
              href="/profile"
              title={userName}
              data-tour="profile"
              className={`sb-row flex items-center gap-2.5 rounded-xl px-2 py-1.5 transition-colors hover:bg-surface-2 flex-1 ${
                path === "/profile" ? "bg-surface-2" : ""
              }`}
            >
              <Avatar name={userName} color={userColor} icon={userIcon} size={36} />
              <div className="sb-text min-w-0 flex-1">
                <div className="truncate text-sm font-bold">{userName}</div>
                <div className="text-[11px] text-muted">הפרופיל שלי ›</div>
              </div>
            </Link>
            <Link
              href="/settings"
              title="הגדרות"
              aria-label="הגדרות"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-muted transition-colors hover:bg-surface-2 hover:text-fg sb-text"
            >
              <IconSettings className="h-5 w-5" />
            </Link>
          </div>
          <Link href="/feedback" className="nav-link w-full" title="משוב והצעות">
            <svg viewBox="0 0 24 24" className="h-[22px] w-[22px] shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
            <span className="sb-text">משוב והצעות</span>
          </Link>
          <Link href="/help" className="nav-link w-full" title="עזרה וחוקי המשחק">
            <IconHelp className="h-[22px] w-[22px] shrink-0" />
            <span className="sb-text">עזרה וחוקי המשחק</span>
          </Link>
        </div>
      </aside>

      {/* Content column — centered with a sane cap so wide screens don't sprawl */}
      <div className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-6xl pb-28 lg:pb-12">{children}</div>
      </div>

      {/* Mobile bottom tab bar — ניחושים sits dead-center as a raised primary
          button (the daily action), flanked by the two play surfaces (ליגות,
          שוק), with discover + profile on the ends. */}
      {mobileTabs}
    </div>
  );
}
