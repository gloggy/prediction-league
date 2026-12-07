import type { IconName } from "./icons";

// Single source of truth for the primary navigation, shared by the desktop
// sidebar and the mobile tab bar so they never drift apart.
export interface NavItem {
  id: string; // stable key, so the mobile bar can reorder reliably
  href: string;
  label: string;
  icon: IconName;
  match: (path: string) => boolean;
  badge?: string;
}

export function buildNav(leagueId: string | undefined, isAdmin: boolean): NavItem[] {
  const items: NavItem[] = [
    { id: "today", href: "/today", label: "שאלות", icon: "today", match: (p) => p === "/today" },
    {
      id: "league",
      href: leagueId ? `/league/${leagueId}` : "/today",
      label: "ליגות",
      icon: "league",
      match: (p) => p.startsWith("/league"),
    },
    { id: "explore", href: "/explore", label: "הצטרף", icon: "explore", match: (p) => p === "/explore" },
    { id: "market", href: "/market", label: "שוק", icon: "market", badge: "בטא", match: (p) => p.startsWith("/market") },
  ];
  if (isAdmin) {
    items.push({ id: "admin", href: "/admin", label: "ניהול", icon: "admin", match: (p) => p.startsWith("/admin") });
  }
  return items;
}
