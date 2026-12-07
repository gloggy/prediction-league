"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";

// A form submit button that gives instant feedback: the moment it's pressed it
// shows a spinner and disables itself (and ignores repeat taps) while the server
// action runs. This is the "big app" responsiveness — no dead time between the
// click and the result. Drop it in place of a <button type="submit"> inside any
// server-action <form>.
export function SubmitButton({
  children,
  className = "",
  pendingText,
  disabled = false,
}: {
  children: ReactNode;
  className?: string;
  pendingText?: ReactNode;
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending || disabled} aria-busy={pending} className={className}>
      {pending ? (
        <span className="inline-flex items-center justify-center gap-2">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
          {pendingText ?? children}
        </span>
      ) : (
        children
      )}
    </button>
  );
}
