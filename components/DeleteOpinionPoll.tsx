"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteOpinionAction } from "@/app/actions";

// Manager-only: remove one of the league's opinion polls. Shown on the poll card.
export function DeleteOpinionPoll({ questionId }: { questionId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();

  const del = () => {
    if (typeof window !== "undefined" && !window.confirm("למחוק את שאלת דעת הקהל?")) return;
    start(async () => {
      await deleteOpinionAction(questionId);
      router.refresh();
    });
  };

  return (
    <button
      type="button"
      onClick={del}
      disabled={pending}
      className="text-muted/60 transition-colors hover:text-wrong disabled:opacity-50"
      title="מחק שאלה"
      aria-label="מחק שאלת דעת קהל"
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m2 0v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6" />
      </svg>
    </button>
  );
}
