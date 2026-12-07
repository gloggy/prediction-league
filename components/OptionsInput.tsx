"use client";

import { useState } from "react";
import { IconX, IconPlus } from "@/components/icons";

export function OptionsInput({ initial }: { initial?: string[] }) {
  const [options, setOptions] = useState<string[]>(
    initial && initial.length >= 2 ? initial : ["", ""],
  );

  const updateOption = (index: number, value: string) => {
    const newOptions = [...options];
    newOptions[index] = value;
    setOptions(newOptions);
  };

  const removeOption = (index: number) => {
    if (options.length <= 2) return;
    setOptions(options.filter((_, i) => i !== index));
  };

  const addOption = () => {
    setOptions([...options, ""]);
  };

  const joinedOptions = options.filter(o => o.trim() !== "").join("\n");

  return (
    <div className="flex flex-col gap-2">
      <input type="hidden" name="options" value={joinedOptions} />
      {options.map((opt, i) => (
        <div key={i} className="flex items-center gap-2">
          <input
            className="input flex-1"
            placeholder={`תשובה ${i + 1}`}
            value={opt}
            onChange={(e) => updateOption(i, e.target.value)}
            required={i < 2}
          />
          {options.length > 2 && (
            <button
              type="button"
              onClick={() => removeOption(i)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface-2 text-muted transition-colors hover:border-wrong hover:text-wrong"
              title="הסר תשובה"
            >
              <IconX className="h-4 w-4" />
            </button>
          )}
        </div>
      ))}
      <button
        type="button"
        onClick={addOption}
        className="flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-line/70 bg-surface-2/50 py-2.5 text-sm font-bold text-muted transition-colors hover:border-brand/50 hover:text-brand"
      >
        <IconPlus className="h-4 w-4" /> הוסף תשובה
      </button>
    </div>
  );
}
