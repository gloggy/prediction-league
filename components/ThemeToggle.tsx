"use client";

import { useEffect, useState } from "react";
import { IconSun, IconMoon } from "./icons";

// Desktop light/dark switch. The actual theme is applied by toggling a `.light`
// class on <html> (see globals.css tokens); we persist the choice and restore
// it before paint via the inline script in app/layout.tsx.
export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const [theme, setTheme] = useState<"dark" | "light" | null>(null);

  useEffect(() => {
    setTheme(document.documentElement.classList.contains("light") ? "light" : "dark");
  }, []);

  const toggle = () => {
    const next = theme === "light" ? "dark" : "light";
    document.documentElement.classList.toggle("light", next === "light");
    try {
      localStorage.setItem("amarti-theme", next);
    } catch {}
    setTheme(next);
  };

  const icon = theme === "light" ? <IconMoon className="h-[18px] w-[18px]" /> : <IconSun className="h-[18px] w-[18px]" />;
  const title = theme === "light" ? "מצב כהה" : "מצב בהיר";

  if (compact) {
    return (
      <button
        onClick={toggle}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-surface-2 text-muted transition-colors hover:border-line-2 hover:text-fg"
        aria-label="החלף מצב תצוגה"
        title={title}
      >
        {icon}
      </button>
    );
  }

  return (
    <button onClick={toggle} className="nav-link w-full" aria-label="החלף מצב תצוגה">
      {icon}
      {theme === null ? "מצב תצוגה" : title}
    </button>
  );
}
