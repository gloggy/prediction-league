"use client";

import { useState } from "react";
import { BANNERS } from "@/lib/banners";
import { AVATAR_ICONS } from "@/lib/avatars";
import { welcomeBannerAction } from "@/app/actions";
import { Avatar } from "./Avatar";

// "Choose your look" step of onboarding: pick a logo (emoji avatar) + a banner,
// with a live profile preview, then continue.
export function OnboardLookPicker({
  name,
  color,
  initialBanner,
  initialIcon,
}: {
  name: string;
  color: string;
  initialBanner: string;
  initialIcon?: string;
}) {
  const [banner, setBanner] = useState(initialBanner);
  const [icon, setIcon] = useState(initialIcon ?? "");
  const bg = BANNERS.find((b) => b.id === banner)?.gradient ?? BANNERS[0].gradient;

  return (
    <form action={welcomeBannerAction} className="flex flex-col gap-4">
      <input type="hidden" name="banner" value={banner} />
      <input type="hidden" name="avatar" value={icon || "none"} />

      {/* Live preview */}
      <div className="overflow-hidden rounded-card border border-line bg-surface">
        <div className="h-16" style={{ background: bg }} />
        <div className="flex items-center gap-3 px-3 pb-3">
          <div className="-mt-7 rounded-full ring-4 ring-surface">
            <Avatar name={name} color={color} icon={icon || undefined} size={56} />
          </div>
          <div className="pt-7 font-extrabold">{name || "הכינוי שלכם"}</div>
        </div>
      </div>

      <div>
        <div className="label">לוגו</div>
        <div className="grid grid-cols-8 gap-2">
          <button
            type="button"
            onClick={() => setIcon("")}
            title="ראשי תיבות"
            className={`flex items-center justify-center rounded-lg border-2 p-0.5 ${
              !icon ? "border-brand" : "border-transparent"
            }`}
          >
            <Avatar name={name} color={color} size={30} />
          </button>
          {AVATAR_ICONS.map((em) => (
            <button
              type="button"
              key={em}
              onClick={() => setIcon(em)}
              title={em}
              className={`flex items-center justify-center rounded-lg border-2 p-0.5 transition-transform hover:scale-[1.05] ${
                icon === em ? "border-brand" : "border-transparent"
              }`}
            >
              <Avatar name={name} color={color} icon={em} size={30} />
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="label">באנר</div>
        <div className="grid grid-cols-8 gap-2">
          {BANNERS.map((b) => (
            <button
              type="button"
              key={b.id}
              onClick={() => setBanner(b.id)}
              title={b.name}
              aria-label={`באנר ${b.name}`}
              className={`h-9 rounded-lg border-2 transition-transform hover:scale-[1.05] ${
                banner === b.id ? "border-brand" : "border-transparent"
              }`}
              style={{ background: b.gradient }}
            />
          ))}
        </div>
      </div>

      <button type="submit" className="btn-brand btn-lg w-full">המשך</button>
    </form>
  );
}
