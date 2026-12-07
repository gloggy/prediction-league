import { ImageResponse } from "next/og";
import { getDb } from "@/lib/db";
import { getLeague, getQuestion, getUser, questionStats } from "@/lib/data";
import { ogFonts } from "@/lib/og-fonts";
import { APP_NAME } from "@/lib/constants";

// The share card: a 1080x1080 PNG. The single most important visual asset in
// the product — it's the only free acquisition channel. Rendered server-side so
// it works as a real image URL in WhatsApp.

export async function GET(_req: Request, { params }: { params: { voteId: string } }) {
  const vote = (await getDb()).votes.find((v) => v.id === params.voteId);
  if (!vote) return new Response("not found", { status: 404 });

  const question = await getQuestion(vote.question_id);
  const user = await getUser(vote.user_id);
  const league = await getLeague(vote.league_id);
  if (!question || !user || !league) return new Response("not found", { status: 404 });

  const answer = question.options.find((o) => o.id === vote.option_id)?.text_he ?? "";
  const { correct, total } = await questionStats(question.id, league.id);
  const isCorrect = vote.is_correct === true;
  const undecided = vote.is_correct === null;

  const accent = isCorrect ? "#34D399" : undecided ? "#FFD23F" : "#F87171";
  const headline = isCorrect ? "צדקתי" : undecided ? "ניחשתי" : "טעיתי";
  const emoji = isCorrect ? "🎯" : undecided ? "🤔" : "🙈";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%", height: "100%", display: "flex", flexDirection: "column",
          justifyContent: "space-between", padding: 80, background: "#0a0e1f",
          fontFamily: "Heebo", position: "relative",
        }}
      >
        {/* accent glow */}
        <div
          style={{
            position: "absolute", top: -220, left: -180, width: 620, height: 620,
            borderRadius: 620, background: accent, opacity: 0.16, display: "flex",
          }}
        />
        <div
          style={{
            position: "absolute", bottom: -260, right: -160, width: 560, height: 560,
            borderRadius: 560, background: "#FFD23F", opacity: 0.08, display: "flex",
          }}
        />

        {/* Top: result headline (RTL: text hugs the right, emoji to its left) */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
          <div style={{ display: "flex", direction: "rtl", fontSize: 44, color: "#9AA6C7", fontWeight: 700 }}>
            {user.display_name} ניחש
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 24, marginTop: 8 }}>
            <div style={{ display: "flex", fontSize: 160 }}>{emoji}</div>
            <div style={{ display: "flex", direction: "rtl", fontSize: 200, fontWeight: 800, color: accent, lineHeight: 1 }}>
              {headline}
            </div>
          </div>
        </div>

        {/* Middle: the question + the pick (all right-aligned) */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 28 }}>
          <div
            style={{
              display: "flex", direction: "rtl", justifyContent: "flex-end", width: "100%",
              fontSize: 60, fontWeight: 700, color: "#F6F8FF", lineHeight: 1.25, textAlign: "right",
            }}
          >
            ״{question.text_he}״
          </div>
          <div style={{ display: "flex", direction: "rtl", fontSize: 48, color: "#FFD23F", fontWeight: 800 }}>
            בחרתי: {answer}
          </div>
          {total > 0 && (
            <div style={{ display: "flex", direction: "rtl", fontSize: 42, color: "#9AA6C7", fontWeight: 700 }}>
              {correct} מתוך {total} בליגה צדקו
            </div>
          )}
        </div>

        {/* Bottom: league on the left, brand on the right (RTL) */}
        <div
          style={{
            display: "flex", alignItems: "center", justifyContent: "space-between",
            borderTop: "2px solid #26304F", paddingTop: 36,
          }}
        >
          <div style={{ display: "flex", direction: "rtl", fontSize: 34, color: "#9AA6C7", fontWeight: 700 }}>
            ליגת {league.name}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
            <div
              style={{
                width: 84, height: 84, borderRadius: 26, background: "#FFD23F",
                display: "flex", alignItems: "center", justifyContent: "center",
                color: "#0a0e1f", fontSize: 52, fontWeight: 800,
              }}
            >
              א
            </div>
            <div style={{ display: "flex", direction: "rtl", fontSize: 52, fontWeight: 800, color: "#F6F8FF" }}>
              {APP_NAME}
            </div>
          </div>
        </div>
      </div>
    ),
    {
      width: 1080,
      height: 1080,
      fonts: await ogFonts(),
      // No long cache during alpha so card tweaks show immediately.
      headers: { "Cache-Control": "no-store, max-age=0" },
    },
  );
}
