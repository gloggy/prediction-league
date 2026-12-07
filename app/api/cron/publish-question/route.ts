import { NextResponse } from "next/server";
import { isAuthorizedCron } from "@/lib/cron-auth";
import { adminCreateQuestion, recordGenLog } from "@/lib/data";
import { jlmWallClockToUtcIso } from "@/lib/time";

// The daily bot posts here after it has generated + validated a question (slow
// work done off-platform). This endpoint re-validates and inserts (fast), and
// logs every attempt. CRON_SECRET auth. Two shapes:
//   { publish: {...question...} }  → insert + log 'published'
//   { logDrop: { category_id, topic, drop_reason, est_probability } } → log 'dropped'
export const dynamic = "force-dynamic";

const DT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

export async function POST(request: Request) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: any;
  try { body = await request.json(); } catch { return NextResponse.json({ ok: false, error: "bad_json" }, { status: 400 }); }

  if (body?.logDrop) {
    const d = body.logDrop;
    await recordGenLog({
      categoryId: Number(d.category_id), topic: String(d.topic ?? ""),
      status: "dropped", dropReason: String(d.drop_reason ?? "").slice(0, 200),
      estProbability: typeof d.est_probability === "number" ? d.est_probability : null,
    });
    return NextResponse.json({ ok: true, logged: true });
  }

  const p = body?.publish;
  if (!p) return NextResponse.json({ ok: false, error: "missing_publish" }, { status: 400 });

  const categoryId = Number(p.category_id);
  const options = (Array.isArray(p.options) ? p.options : []).map((t: any) => String(t).trim()).filter(Boolean).slice(0, 4);
  if (!categoryId || options.length < 2) return NextResponse.json({ ok: false, error: "invalid_question" }, { status: 422 });
  if (![p.opens_at, p.closes_at, p.resolves_at].every((s: any) => DT.test(s))) {
    return NextResponse.json({ ok: false, error: "bad_dates" }, { status: 422 });
  }

  // Re-validate timing server-side (the bot already did, but never trust input).
  const ot = Date.parse(jlmWallClockToUtcIso(p.opens_at));
  const ct = Date.parse(jlmWallClockToUtcIso(p.closes_at));
  const rt = Date.parse(jlmWallClockToUtcIso(p.resolves_at));
  if (!(ot < ct) || !(rt >= ct) || ct <= Date.now()) {
    return NextResponse.json({ ok: false, error: "bad_timing" }, { status: 422 });
  }

  const q = await adminCreateQuestion({
    text_he: String(p.text_he ?? "").trim(),
    category_id: categoryId,
    options: options.map((text_he: string, i: number) => ({ id: String.fromCharCode(97 + i), text_he })),
    opens_at: new Date(ot).toISOString(),
    closes_at: new Date(ct).toISOString(),
    resolves_at: new Date(rt).toISOString(),
    is_market: !!p.is_market,
    resolution: p.resolution === "consensus" ? "consensus" : "external",
    resolution_meta: p.resolution_meta && typeof p.resolution_meta === "object" ? p.resolution_meta : null,
  });

  await recordGenLog({
    categoryId, topic: String(p.topic ?? ""), status: "published",
    estProbability: typeof p.est_probability === "number" ? p.est_probability : null, questionId: q.id,
  });
  return NextResponse.json({ ok: true, questionId: q.id });
}
