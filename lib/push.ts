import webpush from "web-push";

// Server-only Web Push sender. VAPID keys come from env (the user sets them in
// Vercel — see the deploy note). If they're absent the feature is simply inert:
// sendPush returns "skip" and nothing is sent, so the app/cron never errors.
// This module imports the Node `web-push` lib, so ONLY server code (the cron
// route) may import it — never a client component or the wide data layer.

let ready: boolean | null = null;

function configure(): boolean {
  if (ready !== null) return ready;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) {
    ready = false;
    return false;
  }
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:noreply@amarti-lachem.app", pub, priv);
  ready = true;
  return true;
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  icon?: string;
}

export interface PushTargetSub {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export type PushResult = "ok" | "gone" | "skip" | "error";

/** Send one notification. "gone" = the subscription is dead (404/410) and should
 * be deleted; "skip" = VAPID not configured. Never throws. */
export async function sendPush(sub: PushTargetSub, payload: PushPayload): Promise<PushResult> {
  if (!configure()) return "skip";
  try {
    await webpush.sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify(payload),
      { TTL: 12 * 3600 }, // a daily nudge is worthless a day later
    );
    return "ok";
  } catch (e) {
    const code = (e as { statusCode?: number })?.statusCode;
    return code === 404 || code === 410 ? "gone" : "error";
  }
}

export function pushConfigured(): boolean {
  return configure();
}
