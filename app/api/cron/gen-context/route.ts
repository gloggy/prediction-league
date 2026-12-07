import { NextResponse } from "next/server";
import { isAuthorizedCron } from "@/lib/cron-auth";
import { genContext } from "@/lib/data";

// Context for the daily generation bot: active categories + how many open
// questions each already has + recent texts (dedup). Fast snapshot read; the slow
// LLM work happens off-platform in scripts/agent-generator.mjs. CRON_SECRET auth.
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const categories = await genContext();
  return NextResponse.json({ ok: true, categories });
}
