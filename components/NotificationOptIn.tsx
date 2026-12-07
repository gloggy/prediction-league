"use client";

import { useEffect, useState } from "react";
import { subscribePushAction } from "@/app/actions";

// VAPID base64url → Uint8Array (PushManager.subscribe needs the raw key).
function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

const DISMISS_KEY = "amarti_push_dismissed";
const VAPID = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

// A dismissible opt-in for the daily reminder. Only shows when the browser
// supports Web Push, keys are configured, and the user hasn't already
// subscribed or dismissed it. Web push needs an explicit user gesture +
// permission — it can't be auto-enabled.
export function NotificationOptIn() {
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [state, setState] = useState<"idle" | "blocked" | "done" | "error">("idle");

  useEffect(() => {
    if (!VAPID) return;
    const supported =
      typeof window !== "undefined" &&
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window;
    if (!supported) return;
    if (Notification.permission === "denied") return;
    let dismissed = false;
    try { dismissed = localStorage.getItem(DISMISS_KEY) === "1"; } catch {}
    if (dismissed) return;
    // Already subscribed on this device? Then don't nag.
    navigator.serviceWorker.ready
      .then((reg) => reg.pushManager.getSubscription())
      .then((sub) => { if (!sub) setShow(true); })
      .catch(() => setShow(true));
  }, []);

  const dismiss = () => {
    try { localStorage.setItem(DISMISS_KEY, "1"); } catch {}
    setShow(false);
  };

  const enable = async () => {
    if (!VAPID) return;
    setBusy(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { setState("blocked"); setBusy(false); return; }
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID),
      });
      const res = await subscribePushAction(sub.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } });
      if (res.ok) {
        setState("done");
        try { localStorage.setItem(DISMISS_KEY, "1"); } catch {}
        setTimeout(() => setShow(false), 1600);
      } else {
        setState("error");
      }
    } catch {
      setState("error");
    }
    setBusy(false);
  };

  if (!show) return null;

  return (
    <div className="animate-fade-up flex items-center gap-3 rounded-card border border-brand/30 bg-brand/[0.07] p-3">
      <span className="text-2xl" aria-hidden>🔔</span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-extrabold leading-tight">תזכורת יומית קצרה</p>
        <p className="mt-0.5 text-xs text-muted">
          {state === "blocked"
            ? "ההתראות חסומות בדפדפן — אפשרו אותן בהגדרות האתר."
            : state === "error"
            ? "משהו השתבש — נסו שוב מאוחר יותר."
            : state === "done"
            ? "מעולה! נשלח לכם תזכורת אחת ביום ✓"
            : "נזכיר לכם פעם ביום לענות ולשמור על הרצף 🔥"}
        </p>
      </div>
      {state !== "done" && (
        <div className="flex shrink-0 items-center gap-1.5">
          <button type="button" onClick={enable} disabled={busy} className="btn-brand btn-sm disabled:opacity-50">
            {busy ? "מפעיל…" : "הפעלה"}
          </button>
          <button type="button" onClick={dismiss} aria-label="לא עכשיו" className="px-1.5 text-muted transition-colors hover:text-fg">✕</button>
        </div>
      )}
    </div>
  );
}
