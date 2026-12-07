import Link from "next/link";
import type { ReactNode } from "react";
import { Mascot, type MascotPose } from "./Mascot";

// Friendly placeholder for empty lists/screens: the mascot (or an emoji badge),
// a title, an optional explainer, and a strong CTA. Pass `cta` for a link button,
// or `children` for a custom action (e.g. a server-action form).
export function EmptyState({
  emoji,
  mascot,
  title,
  subtitle,
  cta,
  children,
  className = "",
}: {
  emoji: string;
  mascot?: MascotPose;
  title: string;
  subtitle?: string;
  cta?: { href: string; label: string };
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-col items-center justify-center gap-4 px-6 py-12 text-center ${className}`}>
      {mascot ? (
        <Mascot pose={mascot} size={132} float fallbackEmoji={emoji} className="drop-shadow-[0_14px_30px_rgba(255,178,46,0.16)]" />
      ) : (
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand/10 text-3xl ring-1 ring-brand/20">
          <span aria-hidden>{emoji}</span>
        </div>
      )}
      <div>
        <p className="text-lg font-extrabold text-fg">{title}</p>
        {subtitle && <p className="mx-auto mt-1 max-w-xs text-sm text-muted">{subtitle}</p>}
      </div>
      {cta && (
        <Link href={cta.href} className="btn-brand btn-sm">
          {cta.label}
        </Link>
      )}
      {children}
    </div>
  );
}
