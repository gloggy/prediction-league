"use client";

import { useEffect, useState } from "react";
import { createSupabaseBrowser } from "@/lib/supabase/client";
import { Avatar } from "./Avatar";

interface Member {
  id: string;
  name: string;
  color: string;
  icon?: string;
}

// Live "who's here right now" indicator for a league, via Supabase Realtime
// presence — ephemeral (no DB table, no migration) and keyed per league. Each
// open tab tracks itself; we de-dupe by user id (multiple tabs = one person).
// Shows only when at least one OTHER member is connected, so the viewer never
// sees a lonely "1". Degrades to hidden if Realtime is unreachable.
export function LeaguePresence({ leagueId, me }: { leagueId: string; me: Member }) {
  const [online, setOnline] = useState<Member[]>([]);

  useEffect(() => {
    const sb = createSupabaseBrowser();
    const channel = sb.channel(`presence-league-${leagueId}`, {
      config: { presence: { key: me.id } },
    });

    channel
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState() as unknown as Record<string, Array<Partial<Member>>>;
        const seen = new Map<string, Member>();
        for (const key of Object.keys(state)) {
          const meta = state[key]?.[0];
          seen.set(key, {
            id: key,
            name: meta?.name ?? "משתתף",
            color: meta?.color ?? "#6C5CE7",
            icon: meta?.icon,
          });
        }
        setOnline([...seen.values()]);
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          channel.track({ name: me.name, color: me.color, icon: me.icon });
        }
      });

    return () => {
      sb.removeChannel(channel);
    };
  }, [leagueId, me.id, me.name, me.color, me.icon]);

  const count = online.length;
  if (count < 2) return null; // meaningful only when someone else is here too

  const others = online.filter((o) => o.id !== me.id).slice(0, 3);

  return (
    <div className="flex min-w-0 items-center gap-1.5 rounded-full border border-correct/30 bg-correct/10 px-2.5 py-1">
      <span className="relative flex h-2 w-2 shrink-0" aria-hidden>
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-correct opacity-75" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-correct" />
      </span>
      <span className="whitespace-nowrap text-xs font-extrabold text-correct">{count} מחוברים</span>
      {others.length > 0 && (
        <span className="hidden items-center sm:flex" dir="ltr">
          {others.map((o, i) => (
            <span key={o.id} className={i > 0 ? "-ms-1.5" : ""}>
              <span className="block rounded-full ring-2 ring-ink">
                <Avatar name={o.name} color={o.color} icon={o.icon} size={18} />
              </span>
            </span>
          ))}
        </span>
      )}
    </div>
  );
}
