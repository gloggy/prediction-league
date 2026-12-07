import { ImageResponse } from "next/og";
import { getLeague, weeklyChampion } from "@/lib/data";
import { ogFonts } from "@/lib/og-fonts";
import { APP_NAME } from "@/lib/constants";

// 1080x1080 trophy card for the weekly champion — gold theme, built to brag.
// (Dynamic; not prerendered — see app/icon.tsx for the @vercel/og note.)
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { leagueId: string } }) {
  const champ = await weeklyChampion(params.leagueId);
  const league = await getLeague(params.leagueId);
  if (!champ || !league) return new Response("not found", { status: 404 });

  const title = champ.period === "last" ? "חזאי השבוע" : "מוביל השבוע";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%", height: "100%", display: "flex", flexDirection: "column",
          alignItems: "center", justifyContent: "center", gap: 24, padding: 80,
          background: "#0a0e1f", fontFamily: "Heebo", position: "relative",
        }}
      >
        <div
          style={{
            position: "absolute", top: -200, left: -120, width: 600, height: 600,
            borderRadius: 600, background: "#FFD23F", opacity: 0.14, display: "flex",
          }}
        />
        <div style={{ display: "flex", fontSize: 280, lineHeight: 1 }}>🏆</div>
        <div style={{ display: "flex", fontSize: 56, fontWeight: 700, color: "#9AA6C7" }}>
          {title}
        </div>
        <div style={{ display: "flex", fontSize: 150, fontWeight: 800, color: "#FFD23F", lineHeight: 1 }}>
          {champ.user.display_name}
        </div>
        <div style={{ display: "flex", fontSize: 60, fontWeight: 700, color: "#F6F8FF" }}>
          {champ.points} נקודות
        </div>
        <div style={{ display: "flex", fontSize: 44, fontWeight: 700, color: "#9AA6C7", marginTop: 8 }}>
          ליגת {league.name}
        </div>

        <div
          style={{
            display: "flex", alignItems: "center", gap: 16, marginTop: 40,
            borderTop: "2px solid #26304F", paddingTop: 32,
          }}
        >
          <div
            style={{
              width: 70, height: 70, borderRadius: 22, background: "#FFD23F",
              display: "flex", alignItems: "center", justifyContent: "center",
              color: "#0a0e1f", fontSize: 44, fontWeight: 800,
            }}
          >
            א
          </div>
          <div style={{ display: "flex", fontSize: 46, fontWeight: 800, color: "#F6F8FF" }}>
            {APP_NAME}
          </div>
        </div>
      </div>
    ),
    {
      width: 1080,
      height: 1080,
      fonts: await ogFonts(),
      headers: { "Cache-Control": "no-store, max-age=0" },
    },
  );
}
