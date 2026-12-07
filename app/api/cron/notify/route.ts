import { NextResponse } from "next/server";
import { isAuthorizedCron } from "@/lib/cron-auth";
import { dailyReminderTargets, deletePushSubscription, markPushed } from "@/lib/data";
import { sendPush, pushConfigured } from "@/lib/push";

// The daily nudge, run once a day by Vercel Cron (see vercel.json). Sends each
// eligible user ONE notification — "save your streak" if they have one, else
// "new questions waiting" — and never twice in a day (markPushed dedup). Dead
// subscriptions (404/410) are pruned. Protected by CRON_SECRET (Bearer token).
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (!pushConfigured()) {
    return NextResponse.json({ ok: true, skipped: "vapid_not_configured" });
  }

  const targets = await dailyReminderTargets();
  const notified: string[] = [];
  let sent = 0;
  let pruned = 0;

  for (const t of targets) {
    let delivered = false;
    for (const sub of t.subs) {
      const res = await sendPush(sub, { title: t.title, body: t.body, url: t.url, icon: t.icon });
      if (res === "gone") { await deletePushSubscription(sub.endpoint); pruned++; }
      else if (res === "ok") { delivered = true; sent++; }
    }
    if (delivered) notified.push(t.userId);
  }
  await markPushed(notified);

  return NextResponse.json({ ok: true, targets: targets.length, users: notified.length, sent, pruned });
}
