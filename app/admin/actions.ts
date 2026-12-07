"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getCurrentUser, isAdmin } from "@/lib/auth";
import {
  adminCreateQuestion, resolveQuestion, resolveMarketQuestion, getQuestion,
  addCategory, setUserBanned, cancelQuestion, getCategories, deleteQuestion,
  setFeedbackResolved, updateQuestion, publishQuestionNow,
} from "@/lib/data";
import { jlmWallClockToUtcIso } from "@/lib/time";

const DT_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/; // datetime-local shape

async function requireAdmin() {
  const u = await getCurrentUser();
  if (!isAdmin(u)) redirect("/login");
}

export async function createQuestionAction(formData: FormData) {
  await requireAdmin();
  const text_he = String(formData.get("text_he") ?? "").trim();
  const category_id = Number(formData.get("category_id"));
  // One option per line in a textarea -> {id:'a','b',...}.
  const options = String(formData.get("options") ?? "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((text_he, i) => ({ id: String.fromCharCode(97 + i), text_he }));

  const opensLocal = String(formData.get("opens_at") ?? "");
  const closesLocal = String(formData.get("closes_at") ?? "");
  const resolvesLocal = String(formData.get("resolves_at") ?? "");

  if (!text_he || !Number.isInteger(category_id) || category_id < 1 || options.length < 2) {
    redirect("/admin?tab=questions&error=missing");
  }
  // Category must exist and be active.
  const cats = await getCategories();
  if (!cats.some((c) => c.id === category_id)) redirect("/admin?tab=questions&error=cat");

  // Datetimes must be well-formed and correctly ordered (opens < closes; if a
  // resolution time is given it must be at/after closing). Validates before
  // converting so a garbage value can't 500 or write a broken timestamp.
  if (!DT_RE.test(opensLocal) || !DT_RE.test(closesLocal) || (resolvesLocal && !DT_RE.test(resolvesLocal))) {
    redirect("/admin?tab=questions&error=time");
  }
  const opensIso = jlmWallClockToUtcIso(opensLocal);
  const closesIso = jlmWallClockToUtcIso(closesLocal);
  const resolvesIso = resolvesLocal ? jlmWallClockToUtcIso(resolvesLocal) : null;
  const ot = Date.parse(opensIso);
  const ct = Date.parse(closesIso);
  const rt = resolvesIso ? Date.parse(resolvesIso) : null;
  if (!Number.isFinite(ot) || !Number.isFinite(ct) || ot >= ct || (rt !== null && (!Number.isFinite(rt) || rt < ct))) {
    redirect("/admin?tab=questions&error=time");
  }

  await adminCreateQuestion({
    text_he,
    category_id,
    options,
    opens_at: opensIso,
    closes_at: closesIso,
    resolves_at: resolvesIso,
    is_market: formData.get("is_market") != null,
    resolution: formData.get("self_resolve") != null ? "consensus" : "external",
    resolve_rules: String(formData.get("resolve_rules") ?? ""),
  });
  revalidatePath("/admin");
  redirect("/admin?tab=questions&created=1");
}

// Change just a question's category (the inline "החלף נושא" control). Validates
// the target is an active category before writing.
export async function updateQuestionCategoryAction(formData: FormData) {
  await requireAdmin();
  const questionId = String(formData.get("questionId") ?? "");
  const category_id = Number(formData.get("category_id"));
  if (questionId && Number.isInteger(category_id) && category_id >= 1) {
    const cats = await getCategories();
    if (cats.some((c) => c.id === category_id)) {
      await updateQuestion(questionId, { category_id });
    }
  }
  revalidatePath("/admin");
  revalidatePath("/today");
  // Stay put — the new category shows on the question in place.
}

// Edit a draft in place: text, options, category, and the three datetimes.
// Mirrors createQuestionAction's validation (order + format).
export async function updateQuestionAction(formData: FormData) {
  await requireAdmin();
  const questionId = String(formData.get("questionId") ?? "");
  const text_he = String(formData.get("text_he") ?? "").trim();
  const category_id = Number(formData.get("category_id"));
  const options = String(formData.get("options") ?? "")
    .split("\n").map((s) => s.trim()).filter(Boolean)
    .map((text_he, i) => ({ id: String.fromCharCode(97 + i), text_he }));
  const opensLocal = String(formData.get("opens_at") ?? "");
  const closesLocal = String(formData.get("closes_at") ?? "");
  const resolvesLocal = String(formData.get("resolves_at") ?? "");

  if (!questionId || !text_he || !Number.isInteger(category_id) || category_id < 1 || options.length < 2) {
    redirect("/admin?tab=questions&error=missing");
  }
  const cats = await getCategories();
  if (!cats.some((c) => c.id === category_id)) redirect("/admin?tab=questions&error=cat");

  if (!DT_RE.test(opensLocal) || !DT_RE.test(closesLocal) || (resolvesLocal && !DT_RE.test(resolvesLocal))) {
    redirect("/admin?tab=questions&error=time");
  }
  const opensIso = jlmWallClockToUtcIso(opensLocal);
  const closesIso = jlmWallClockToUtcIso(closesLocal);
  const resolvesIso = resolvesLocal ? jlmWallClockToUtcIso(resolvesLocal) : null;
  const ot = Date.parse(opensIso), ct = Date.parse(closesIso), rt = resolvesIso ? Date.parse(resolvesIso) : null;
  if (!Number.isFinite(ot) || !Number.isFinite(ct) || ot >= ct || (rt !== null && (!Number.isFinite(rt) || rt < ct))) {
    redirect("/admin?tab=questions&error=time");
  }

  await updateQuestion(questionId, {
    text_he, category_id, options,
    opens_at: opensIso, closes_at: closesIso, resolves_at: resolvesIso,
    resolve_rules: String(formData.get("resolve_rules") ?? ""),
  });
  revalidatePath("/admin");
  revalidatePath("/today");
  revalidatePath("/market");
  // Stay put — the edited question updates in place.
}

// Take a draft live right now.
export async function publishQuestionAction(formData: FormData) {
  await requireAdmin();
  const questionId = String(formData.get("questionId") ?? "");
  if (questionId) await publishQuestionNow(questionId);
  revalidatePath("/admin");
  revalidatePath("/today");
  // Stay put — the draft flips to "פתוחה" in place.
}

export async function resolveAction(formData: FormData) {
  await requireAdmin();
  const questionId = String(formData.get("questionId") ?? "");
  const correct = String(formData.get("correct_option_id") ?? "");
  if (questionId && correct) {
    // Market questions pay out parimutuel; league questions score votes. The
    // two resolution paths are fully separate.
    const q = await getQuestion(questionId);
    if (q?.is_market) await resolveMarketQuestion(questionId, correct);
    else await resolveQuestion(questionId, correct);
  }
  revalidatePath("/admin");
  revalidatePath("/today");
  revalidatePath("/market");
  // Stay put — the question flips to "הוכרעה" right where the manager is, instead
  // of bouncing them to the top of the tab.
}

export async function cancelQuestionAction(formData: FormData) {
  await requireAdmin();
  const questionId = String(formData.get("questionId") ?? "");
  if (questionId) await cancelQuestion(questionId);
  revalidatePath("/admin");
  revalidatePath("/today");
  revalidatePath("/market");
  // Stay put — the cancelled question updates in place.
}

export async function addCategoryAction(formData: FormData) {
  await requireAdmin();
  const slug = String(formData.get("slug") ?? "").trim();
  const name_he = String(formData.get("name_he") ?? "").trim();
  // Accept only a #RRGGBB value from the swatch picker; ignore anything else.
  const colorRaw = String(formData.get("color") ?? "").trim();
  const color = /^#[0-9a-fA-F]{6}$/.test(colorRaw) ? colorRaw : undefined;
  if (slug && name_he) await addCategory(slug, name_he, color);
  revalidatePath("/admin");
  // Stay put — the new category appears in the pickers in place (no bounce to a
  // filtered questions list).
}

export async function deleteQuestionAction(formData: FormData) {
  await requireAdmin();
  const questionId = String(formData.get("questionId") ?? "");
  if (questionId) await deleteQuestion(questionId);
  revalidatePath("/admin");
  revalidatePath("/today");
  revalidatePath("/market");
  // Stay put — the deleted question disappears from the list in place.
}

export async function resolveFeedbackAction(formData: FormData) {
  await requireAdmin();
  const id = String(formData.get("id") ?? "");
  const resolved = String(formData.get("resolved") ?? "") === "1";
  if (id) await setFeedbackResolved(id, resolved);
  revalidatePath("/admin");
  // Stay put on the feedback tab — the item updates in place.
}

export async function toggleBanAction(formData: FormData) {
  await requireAdmin();
  const userId = String(formData.get("userId") ?? "");
  const banned = String(formData.get("banned") ?? "") === "1";
  if (userId) await setUserBanned(userId, banned);
  revalidatePath("/admin");
  // Stay put on the users tab — the ban state updates in place.
}
