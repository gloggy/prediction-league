"use client";

import { useEffect } from "react";

// Catches any error thrown while rendering a route (e.g. a transient Supabase
// outage in getDb) and shows a friendly retry instead of a crash. Client
// component with a reset() that re-renders the segment.
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    // Surface in logs for debugging; harmless in prod.
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-wrong/10 text-3xl ring-1 ring-wrong/20">
        😵
      </div>
      <div>
        <h1 className="text-2xl font-extrabold">משהו השתבש</h1>
        <p className="mx-auto mt-1 max-w-xs text-sm text-muted">
          נתקלנו בתקלה זמנית. נסו שוב — בדרך כלל זה פותר את זה.
        </p>
      </div>
      <button onClick={reset} className="btn-brand">נסו שוב</button>
      <a href="/" className="text-sm font-bold text-muted hover:text-fg">חזרה למסך הראשי</a>
    </main>
  );
}
