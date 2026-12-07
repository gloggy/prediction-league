"use client";

import { useState, useTransition } from "react";
import { reportAction } from "@/app/actions";

function Flag({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" /><line x1="4" y1="22" x2="4" y2="15" />
    </svg>
  );
}

// Lets a player flag a question or a league (inappropriate, wrong, spam…). Opens
// a small modal; the report is stored as feedback for the admin (no new table).
export function ReportButton({
  kind,
  id,
  label,
  compact = false,
}: {
  kind: "question" | "league" | "opinion" | "comment";
  id: string;
  label: string;
  compact?: boolean; // icon-only (for tight spots like a card header)
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();

  const submit = () =>
    start(async () => {
      await reportAction(kind, id, label, reason);
      setDone(true);
    });

  const noun = kind === "question" ? "שאלה" : kind === "league" ? "ליגה" : kind === "comment" ? "תגובה" : "הודעה";

  return (
    <>
      {compact ? (
        <button
          type="button"
          onClick={() => { setOpen(true); setDone(false); setReason(""); }}
          className="text-muted/50 transition-colors hover:text-wrong"
          title="דווח"
          aria-label={`דווח על ${noun}`}
        >
          <Flag className="h-3.5 w-3.5" />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => { setOpen(true); setDone(false); setReason(""); }}
          className="inline-flex items-center gap-1.5 text-sm font-bold text-muted transition-colors hover:text-wrong"
        >
          <Flag className="h-4 w-4" /> דווח על ה{noun}
        </button>
      )}

      {open && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-ink/80 p-4 backdrop-blur-sm"
          onClick={() => setOpen(false)}
        >
          <div className="card animate-pop-in w-full max-w-sm p-5 text-start" onClick={(e) => e.stopPropagation()}>
            {done ? (
              <div className="text-center">
                <p className="text-3xl">✅</p>
                <p className="mt-2 font-extrabold">תודה על הדיווח</p>
                <p className="mt-1 text-sm text-muted">קיבלנו את הדיווח ונבדוק אותו בהקדם.</p>
                <button className="btn-brand mt-4 w-full" onClick={() => setOpen(false)}>סגור</button>
              </div>
            ) : (
              <>
                <h3 className="font-extrabold">דיווח על {noun}</h3>
                <p className="mt-1 line-clamp-2 text-xs text-muted"><bdi>{label}</bdi></p>
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  rows={3}
                  maxLength={500}
                  placeholder="מה הבעיה? (תוכן לא הולם, טעות, ספאם…)"
                  className="input mt-3 w-full resize-none"
                  autoFocus
                />
                <div className="mt-3 flex gap-2">
                  <button type="button" className="btn-ghost flex-1" onClick={() => setOpen(false)}>ביטול</button>
                  <button
                    type="button"
                    className="btn-brand flex-1 disabled:opacity-50"
                    disabled={pending || reason.trim().length < 3}
                    onClick={submit}
                  >
                    {pending ? "שולח…" : "שלח דיווח"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
