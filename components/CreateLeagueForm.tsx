"use client";

import { useState } from "react";
import { createLeagueAction } from "@/app/actions";
import { CategoryPicker } from "./CategoryPicker";
import { SubmitButton } from "./SubmitButton";
import { NAME_MIN_LEN, NAME_MAX_LEN, MIN_CATEGORIES, MAX_CATEGORIES } from "@/lib/constants";
import { LEAGUE_PRESETS } from "@/lib/league-presets";

interface PickerCategory {
  id: number;
  name_he: string;
  slug: string;
  color?: string;
}

// Create-league as a 2-step wizard so it's not a wall of choices at once:
//   1) name the league, 2) pick a recommended set or build your own (categories
//   shown a few per row, expandable). Client-side gating mirrors the server guard.
export function CreateLeagueForm({ categories }: { categories: PickerCategory[] }) {
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState("");
  const [catCount, setCatCount] = useState(0);
  const nameValid = name.trim().length >= NAME_MIN_LEN;
  const catsValid = catCount >= MIN_CATEGORIES && catCount <= MAX_CATEGORIES;

  // Resolve each preset's slugs to live category ids (skips unknown slugs).
  const bySlug = new Map(categories.map((c) => [c.slug, c.id]));
  const presets = LEAGUE_PRESETS.map((p) => ({
    label: p.label,
    emoji: p.emoji,
    ids: p.slugs.map((s) => bySlug.get(s)).filter((id): id is number => typeof id === "number"),
  })).filter((p) => p.ids.length >= MIN_CATEGORIES);

  return (
    <form action={createLeagueAction} className="card flex flex-col gap-5 p-5 sm:p-7">
      {/* Step indicator */}
      <div className="flex items-center gap-2 text-xs font-bold">
        <span className={`flex h-6 w-6 items-center justify-center rounded-full ${step >= 1 ? "bg-brand text-ink" : "bg-surface-2 text-muted"}`}>1</span>
        <span className={step === 1 ? "text-fg" : "text-muted"}>שם</span>
        <span className="h-px flex-1 bg-line" />
        <span className={step === 2 ? "text-fg" : "text-muted"}>תחומי עניין</span>
        <span className={`flex h-6 w-6 items-center justify-center rounded-full ${step >= 2 ? "bg-brand text-ink" : "bg-surface-2 text-muted"}`}>2</span>
      </div>

      {step === 1 ? (
        <div className="flex flex-col gap-3">
          <div>
            <label className="label">איך תיקרא הליגה?</label>
            <input
              className="input"
              name="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="לדוגמה: החבר׳ה מהשכונה"
              maxLength={NAME_MAX_LEN}
              minLength={NAME_MIN_LEN}
              autoFocus
            />
            <p className="mt-1.5 text-xs text-muted">זה השם שהחבר׳ה יראו כשתזמינו אותם.</p>
          </div>
          <button
            type="button"
            disabled={!nameValid}
            onClick={() => setStep(2)}
            className="btn-brand btn-lg w-full disabled:opacity-50"
          >
            המשך ›
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {/* Carry the name into the submitted form data. */}
          <input type="hidden" name="name" value={name} />
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="label !mb-0.5">בחרו 3–6 תחומי עניין</p>
              <p className="text-xs text-muted">בחרו סט מוכן, או הרכיבו לבד. נשתמש בהם לשאלות היומיות של הליגה.</p>
            </div>
            <button type="button" onClick={() => setStep(1)} className="btn-ghost btn-sm shrink-0">‹ חזרה</button>
          </div>

          <CategoryPicker categories={categories} onCountChange={setCatCount} presets={presets} collapsedRows />

          <div className="flex flex-col gap-2">
            <SubmitButton
              disabled={!catsValid}
              className="btn-brand btn-lg w-full disabled:opacity-50"
              pendingText="יוצר ליגה…"
            >
              צרו ליגה וקבלו קישור הזמנה
            </SubmitButton>
            {!catsValid && (
              <p className="text-center text-xs text-muted">בחרו בין 3 ל-6 קטגוריות כדי להמשיך.</p>
            )}
          </div>
        </div>
      )}
    </form>
  );
}
