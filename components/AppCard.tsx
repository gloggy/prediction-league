import type { ReactNode } from "react";

// Standard surface for the app. Wraps the `.card` token with an optional bordered
// header (title on the start side, `action` on the end side). Use `padded={false}`
// for list/table bodies that manage their own padding, and `hover` for cards that
// are clickable.
export function AppCard({
  title,
  action,
  children,
  padded = true,
  hover = false,
  className = "",
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  padded?: boolean;
  hover?: boolean;
  className?: string;
}) {
  const hasHeader = title != null || action != null;
  return (
    <section className={`card overflow-hidden ${hover ? "card-hover" : ""} ${className}`}>
      {hasHeader && (
        <div className="flex items-center justify-between gap-2 border-b border-line/70 px-4 py-3 lg:px-5">
          {title != null ? <h2 className="card-head truncate">{title}</h2> : <span />}
          {action != null && <div className="shrink-0 text-xs font-medium text-faint">{action}</div>}
        </div>
      )}
      <div className={padded ? "p-4 lg:p-5" : ""}>{children}</div>
    </section>
  );
}
