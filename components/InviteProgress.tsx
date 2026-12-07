import { InviteButton } from "./InviteButton";
import { MIN_LEAGUE_SIZE } from "@/lib/constants";

// Critical-mass invite engine: a progress bar toward a "full" league plus the
// WhatsApp invite. Density is what creates the FOMO that pulls in holdouts, so
// every league under target gets a visible push to grow.
export function InviteProgress({
  memberCount,
  inviteCode,
  leagueName,
}: {
  memberCount: number;
  inviteCode: string;
  leagueName: string;
}) {
  const target = MIN_LEAGUE_SIZE;
  const remaining = Math.max(0, target - memberCount);
  const pct = Math.min(100, Math.round((memberCount / target) * 100));

  return (
    <div className="card flex flex-col gap-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="font-extrabold">
          {remaining > 0 ? `עוד ${remaining} חברים ויש לכם מול מי להשוויץ 🏆` : "הליגה מלאה — תנו בראש! 🏆"}
        </span>
        <span className="text-sm font-bold text-muted">{memberCount}/{target}</span>
      </div>

      <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-2">
        <div className="h-full rounded-full bg-brand-gradient transition-all" style={{ width: `${pct}%` }} />
      </div>

      <p className="text-sm text-muted">
        {remaining > 0
          ? 'כל חבר שמצטרף = עוד מישהו שתוכלו לנצח ולהגיד לו "אמרתי לכם".'
          : "כיף יותר עם יותר אנשים — הזמינו עוד חברים."}
      </p>

      <InviteButton inviteCode={inviteCode} leagueName={leagueName} />
    </div>
  );
}
