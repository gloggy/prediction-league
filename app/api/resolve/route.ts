import { NextResponse } from "next/server";
import { isAuthorizedCron } from "@/lib/cron-auth";
import { getQuestion, resolveQuestion, resolveMarketQuestion, updateQuestion, retryLaterQuestion, setResolutionEvidence } from "@/lib/data";

// Submit an outcome for a question (the agent posts here after it decides).
// Fast + idempotent: resolveQuestion / resolveMarketQuestion atomically claim
// the row, so retries and overlapping runs never double-settle. No LLM call here
// — that happens in the agent, off-platform, with no serverless timeout.
// Authed with CRON_SECRET (Bearer). Body: { questionId, correctOptionId?, postponeTo? }.
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let body: { questionId?: unknown; correctOptionId?: unknown; postponeTo?: unknown; needsHumanResolution?: unknown; retryLater?: unknown; evidence?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "bad_json" }, { status: 400 });
  }

  const questionId = String(body?.questionId ?? "");
  if (!questionId) {
    return NextResponse.json({ ok: false, error: "missing_question_id" }, { status: 400 });
  }

  const postponeTo = body?.postponeTo ? String(body.postponeTo) : undefined;
  const correctOptionId = body?.correctOptionId ? String(body.correctOptionId) : undefined;
  const needsHumanResolution = body?.needsHumanResolution === true;
  const retryLater = body?.retryLater === true;
  const evidence = typeof body?.evidence === "string" ? body.evidence : undefined;

  if (!correctOptionId && !postponeTo && !needsHumanResolution && !retryLater) {
    return NextResponse.json({ ok: false, error: "missing_fields" }, { status: 400 });
  }

  const q = await getQuestion(questionId);
  if (!q) return NextResponse.json({ ok: false, error: "not_found" }, { status: 404 });
  if (q.status === "resolved") return NextResponse.json({ ok: false, error: "already_resolved" }, { status: 409 });
  if (q.status === "cancelled") return NextResponse.json({ ok: false, error: "cancelled" }, { status: 409 });

  // The event isn't decidable yet — back off the next check (or escalate once the
  // backoff schedule is exhausted) instead of re-polling every cron run.
  if (retryLater) {
    const r = await retryLaterQuestion(questionId);
    return NextResponse.json({ ...r, questionId });
  }

  if (needsHumanResolution) {
    const updated = await updateQuestion(questionId, { needs_human_resolution: true });
    return NextResponse.json({
      ok: updated,
      escalated: updated,
      questionId,
      needs_human_resolution: true
    });
  }

  if (postponeTo) {
    const parsed = Date.parse(postponeTo);
    if (isNaN(parsed)) {
      return NextResponse.json({ ok: false, error: "invalid_date" }, { status: 400 });
    }
    const updated = await updateQuestion(questionId, { resolves_at: new Date(parsed).toISOString() });
    return NextResponse.json({
      ok: updated,
      postponed: updated,
      questionId,
      postponeTo: new Date(parsed).toISOString()
    });
  }

  if (correctOptionId) {
    if (!q.options.some((o) => o.id === correctOptionId)) {
      return NextResponse.json({ ok: false, error: "bad_option" }, { status: 422 });
    }

    const resolved = q.is_market
      ? await resolveMarketQuestion(questionId, correctOptionId)
      : await resolveQuestion(questionId, correctOptionId);

    // Record the agent's sources/reasoning for audit + player trust (best-effort).
    if (resolved && evidence) await setResolutionEvidence(questionId, evidence);

    return NextResponse.json({
      ok: resolved,
      resolved,
      questionId,
      correctOptionId,
      is_market: q.is_market,
      ...(resolved ? {} : { error: "not_applied" }),
    });
  }

  return NextResponse.json({ ok: false, error: "invalid_request" }, { status: 400 });
}
