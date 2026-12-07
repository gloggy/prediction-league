import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAuthorizedCron } from "@/lib/cron-auth";
import { resolveDueConsensusQuestions } from "@/lib/data";

// Scheduled status flip, run hourly by Vercel Cron (see vercel.json). Opens
// questions whose opens_at has passed and closes those past closes_at — the same
// transitions tickStatuses() does lazily on read, but guaranteed even when no one
// is browsing. Protected by CRON_SECRET (sent as a Bearer token).
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  // Fail closed: if the secret is unset or doesn't match, reject. (The lazy
  // tickStatuses on page reads keeps statuses correct even if the cron is locked.)
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const sb = createAdminClient();
  const nowIso = new Date().toISOString();

  const opened = await sb.from("questions")
    .update({ status: "open" })
    .eq("status", "draft").lte("opens_at", nowIso)
    .select("id");

  const closed = await sb.from("questions")
    .update({ status: "closed" })
    .eq("status", "open").lte("closes_at", nowIso)
    .select("id");

  // Auto-settle Evergreen "consensus" questions whose close time passed.
  await resolveDueConsensusQuestions();

  return NextResponse.json({
    ok: true,
    opened: opened.data?.length ?? 0,
    closed: closed.data?.length ?? 0,
    at: nowIso,
  });
}
