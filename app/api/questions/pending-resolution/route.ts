import { NextResponse } from "next/server";
import { isAuthorizedCron } from "@/lib/cron-auth";
import { pendingResolutionQuestions } from "@/lib/data";

// The work list for an auto-resolution agent: questions whose resolve-time has
// passed but that aren't settled yet. Fast (a single snapshot read) — the slow
// "did the event happen?" reasoning lives in the agent, not here. Authed with
// CRON_SECRET (Bearer). See docs/AGENT_RESOLVER.md.
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const questions = await pendingResolutionQuestions();
  return NextResponse.json({ ok: true, count: questions.length, questions });
}
