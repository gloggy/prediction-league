"use client";

// Replays the mascot guided tour (GuidedTour) — the listener lives in
// WelcomeModal, which AppShell mounts on every signed-in screen.
export function TourLauncher() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event("amarti-start-tour"))}
      className="btn-brand btn-sm shrink-0"
    >
      🚀 התחילו סיור
    </button>
  );
}
