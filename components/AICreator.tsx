"use client";

import { useState } from "react";
import { generateQuestionsAction, approveAIQuestionAction, type AIQuestion } from "@/app/admin/creator-actions";
import { CategoryChooser } from "@/components/CategoryChooser";
import { groupCategories } from "@/lib/category-groups";

interface Cat { id: number; name_he: string; slug: string; color?: string }

export function AICreator({ categories }: { categories: Cat[] }) {
  const [topic, setTopic] = useState("");
  const [categoryId, setCategoryId] = useState<number>(categories[0]?.id || 1);
  const [count, setCount] = useState<number>(5);
  const [questions, setQuestions] = useState<AIQuestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [flash, setFlash] = useState("");
  const [addMoreLoading, setAddMoreLoading] = useState(false);
  const [addMoreCount, setAddMoreCount] = useState<number>(3);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic) return;
    setLoading(true);
    setError("");
    try {
      const res = await generateQuestionsAction(topic, categoryId, count);
      setQuestions(prev => [...res, ...prev]);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleAddMore = async () => {
    if (!topic) return;
    setAddMoreLoading(true);
    setError("");
    try {
      const existingTexts = questions.map(q => q.text_he);
      const res = await generateQuestionsAction(topic, categoryId, addMoreCount, existingTexts);
      setQuestions(prev => [...prev, ...res]); // append at the bottom
    } catch (err: any) {
      setError(err.message);
    } finally {
      setAddMoreLoading(false);
    }
  };

  const handleApprove = async (q: AIQuestion, catId: number, isMarket: boolean, selfResolve: boolean) => {
    try {
      await approveAIQuestionAction(q, catId, isMarket, selfResolve);
      setQuestions((prev) => prev.filter((item) => item.id !== q.id));
      const label = categories.find((c) => c.id === catId)?.name_he;
      setFlash(`✅ השאלה אושרה ועלתה לאוויר${label ? ` · ${label}` : ""}`);
      setTimeout(() => setFlash(""), 4000);
    } catch (err: any) {
      setError("שגיאה באישור השאלה: " + err.message);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <section className="card p-5 border-brand/30">
        <h3 className="mb-3 font-extrabold text-brand">יוצר שאלות חכם 🤖</h3>
        <p className="mb-4 text-sm text-muted">הזן נושא, וה-AI יחפש מידע עדכני ברשת וייצר עבורך שאלות חיזוי מוכנות עם זמנים מדויקים.</p>

        <form onSubmit={handleGenerate} className="flex flex-col gap-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label className="label">נושא (לדוגמה: בחירות בארה״ב, ליגת האלופות)</label>
              <input
                className="input w-full disabled:opacity-50 disabled:cursor-not-allowed"
                value={topic}
                onChange={e => setTopic(e.target.value)}
                placeholder="חפש נושא..."
                required
                disabled={loading}
              />
            </div>
            <div className="w-24">
              <label className="label">כמות</label>
              <input
                type="number"
                min="1"
                max="20"
                className="input w-full disabled:opacity-50 disabled:cursor-not-allowed"
                value={count}
                onChange={e => setCount(Number(e.target.value))}
                disabled={loading}
                required
              />
            </div>
            <button type="submit" disabled={loading} className="btn-brand h-10 w-full px-6 sm:w-auto disabled:opacity-50 disabled:cursor-not-allowed">
              {loading ? "מייצר..." : "ייצר שאלות 🪄"}
            </button>
          </div>
          <div>
            <label className="label mb-1.5">קטגוריה — בחרו תחום ואז נושא (אפשר לשנות לכל שאלה בנפרד)</label>
            <CategoryChooser categories={categories} value={categoryId} onChange={setCategoryId} size="sm" />
          </div>
        </form>
        <p className="mt-3 text-[11px] font-semibold text-muted opacity-80">
          * שימו לב: ה-Agent קורא את הרשת בזמן אמת ועשוי לרוץ כחצי דקה ואף יותר, כתלות בכמות השאלות המבוקשת.
        </p>
        {error && <p className="mt-3 text-sm font-bold text-wrong">{error}</p>}
        {flash && (
          <div className="mt-3 rounded-xl border border-correct/30 bg-correct/10 px-3 py-2 text-sm font-bold text-correct">
            {flash}
          </div>
        )}
        {loading && (
          <div className="mt-6 flex flex-col items-center justify-center p-6 text-center">
            <div className="text-4xl mb-3 animate-bounce">🤖📰☕</div>
            <p className="text-brand font-bold animate-pulse">ה-AI שלנו סורק את הרשת, שותה קפה ומנסח שאלות חיזוי חכמות...</p>
          </div>
        )}
      </section>

      {questions.length > 0 && (
        <div className="flex flex-col gap-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {questions.map((q) => (
              <QuestionCard
                key={q.id}
                q={q}
                categories={categories}
                defaultCategoryId={categoryId}
                onApprove={handleApprove}
                onReject={() => setQuestions(prev => prev.filter(x => x.id !== q.id))}
              />
            ))}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-3 bg-surface-2 p-4 rounded-xl border border-line">
            <span className="font-bold whitespace-nowrap">חסר לך קצת?</span>
            <div className="flex items-center gap-2">
              <label className="text-sm whitespace-nowrap">הוסף עוד</label>
              <input
                type="number" min="1" max="10"
                className="input w-20 py-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                value={addMoreCount}
                onChange={e => setAddMoreCount(Number(e.target.value))}
                disabled={addMoreLoading}
              />
              <span className="text-sm whitespace-nowrap">שאלות חדשות</span>
            </div>
            <button
              onClick={handleAddMore}
              disabled={addMoreLoading}
              className="btn-brand py-1.5 px-6 sm:mr-auto flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {addMoreLoading ? "מייצר..." : "➕ הוסף שאלות"}
            </button>
          </div>
          {addMoreLoading && (
            <div className="flex items-center justify-center p-2 text-center text-sm font-bold text-brand animate-pulse">
              🤖 ה-Agent מחפש שאלות חדשות...
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function QuestionCard({ q, categories, defaultCategoryId, onApprove, onReject }: {
  q: AIQuestion;
  categories: Cat[];
  defaultCategoryId: number;
  onApprove: (q: AIQuestion, catId: number, isMarket: boolean, selfResolve: boolean) => void;
  onReject: () => void;
}) {
  const [editableQ, setEditableQ] = useState(q);
  const [catId, setCatId] = useState<number>(defaultCategoryId);
  const [isMarket, setIsMarket] = useState(false);
  const [selfResolve, setSelfResolve] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const groups = groupCategories(categories);

  const handleApproveClick = async () => {
    setIsApproving(true);
    await onApprove(editableQ, catId, isMarket, selfResolve);
    setIsApproving(false);
  };

  return (
    <div className="card flex flex-col p-4 border border-brand/30 bg-surface/50 shadow-md">
      <textarea
        className="input mb-3 font-bold resize-none h-20"
        value={editableQ.text_he}
        onChange={e => setEditableQ({...editableQ, text_he: e.target.value})}
      />

      <div className="mb-3 flex flex-col gap-1.5">
        {editableQ.options.map((opt, i) => (
          <div key={i} className="flex gap-2">
            <span className="flex items-center justify-center w-6 h-8 rounded bg-surface-2 text-xs font-bold text-muted">{i+1}</span>
            <input
              className="input flex-1 text-sm py-1.5"
              value={opt}
              onChange={e => {
                const newOpts = [...editableQ.options];
                newOpts[i] = e.target.value;
                setEditableQ({...editableQ, options: newOpts});
              }}
            />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 mb-4">
        <div>
          <label className="label -mb-1 text-[11px]">נפתחת</label>
          <input className="input px-2 py-1.5 text-xs" type="datetime-local" value={editableQ.opens_at} onChange={e => setEditableQ({...editableQ, opens_at: e.target.value})} />
        </div>
        <div>
          <label className="label -mb-1 text-[11px]">נסגרת</label>
          <input className="input px-2 py-1.5 text-xs" type="datetime-local" value={editableQ.closes_at} onChange={e => setEditableQ({...editableQ, closes_at: e.target.value})} />
        </div>
        <div className="col-span-2">
          <label className="label -mb-1 text-[11px]">צפי הכרעה</label>
          <input className="input px-2 py-1.5 text-xs" type="datetime-local" value={editableQ.resolves_at} onChange={e => setEditableQ({...editableQ, resolves_at: e.target.value})} />
        </div>
      </div>

      <div className="mb-3">
        <label className="label -mb-1 text-[11px]">קטגוריה</label>
        <select
          className="input px-2 py-1.5 text-sm w-full"
          value={catId}
          onChange={e => setCatId(Number(e.target.value))}
        >
          {groups.map((g) => (
            <optgroup key={g.key} label={g.label}>
              {g.items.map((c) => <option key={c.id} value={c.id} className="bg-surface">{c.name_he}</option>)}
            </optgroup>
          ))}
        </select>
      </div>

      <div className="mb-5 flex flex-col gap-2 p-3 rounded-xl bg-surface-2">
        <label className="flex items-center gap-2 text-sm font-bold cursor-pointer">
          <input type="checkbox" checked={isMarket} onChange={e => setIsMarket(e.target.checked)} className="h-4 w-4 accent-brand" />
          שאלת שוק (הימור על מטבעות)
        </label>
        <label className="flex items-start gap-2 text-sm font-bold cursor-pointer">
          <input type="checkbox" checked={selfResolve} onChange={e => setSelfResolve(e.target.checked)} className="mt-0.5 h-4 w-4 accent-brand" />
          <span className="text-xs">
            נפתרת לפי הרוב (Evergreen)<br/>
            <span className="text-muted font-normal">נסגרת לבד ללא צורך בהכרעה ידנית.</span>
          </span>
        </label>
      </div>

      <div className="mt-auto flex gap-2">
        <button onClick={onReject} disabled={isApproving} className="btn-ghost flex-1 text-wrong hover:bg-wrong/10">❌ דחה</button>
        <button onClick={handleApproveClick} disabled={isApproving} className="btn-brand flex-1">
          {isApproving ? "מעלה..." : "✅ אשר והעלה"}
        </button>
      </div>
    </div>
  );
}
