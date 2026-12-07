import { ImageResponse } from "next/og";
import { getLeagueByCode, getUser, getLeagueMembers } from "@/lib/data";
import { ogFonts } from "@/lib/og-fonts";
import { rtl } from "@/lib/og-rtl";
import { APP_NAME } from "@/lib/constants";

// The rich link-preview banner WhatsApp shows when an invite is shared. Personalized
// per league (creator + name + member count) for maximum "open me" pull. Hebrew is
// pre-ordered via rtl() because satori has no bidi support.
export const dynamic = "force-dynamic";
export const alt = 'הזמנה ל"אמרתי לכם"';
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image({ params }: { params: { code: string } }) {
  const league = await getLeagueByCode(params.code);
  const creator = league ? await getUser(league.creator_id) : null;
  const members = league ? (await getLeagueMembers(league.id)).length : 0;
  const leagueName = league?.name ?? APP_NAME;
  const creatorName = creator?.display_name ?? "חבר";

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%", height: "100%", display: "flex", flexDirection: "column",
          alignItems: "flex-end", justifyContent: "center", background: "#0a0e1f",
          fontFamily: "Heebo", position: "relative", padding: 52, textAlign: "right",
        }}
      >
        {/* gold ambient glows */}
        <div style={{ position: "absolute", top: -240, left: -180, width: 700, height: 700, borderRadius: 700, background: "#FFD23F", opacity: 0.16, display: "flex" }} />
        <div style={{ position: "absolute", bottom: -280, right: -200, width: 640, height: 640, borderRadius: 640, background: "#FFB02E", opacity: 0.10, display: "flex" }} />

        {/* brand: logo · name · crown */}
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <div style={{ width: 66, height: 66, borderRadius: 18, background: "linear-gradient(135deg,#FFD23F,#FFB02E)", display: "flex", alignItems: "center", justifyContent: "center", color: "#0a0e1f", fontSize: 44, fontWeight: 800 }}>א</div>
          <div style={{ display: "flex", fontSize: 42, fontWeight: 800, color: "#F6F8FF" }}>{rtl(APP_NAME)}</div>
          <div style={{ display: "flex", fontSize: 42 }}>👑</div>
        </div>

        {/* invite line + league name */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", marginTop: 26, gap: 6 }}>
          <div style={{ display: "flex", fontSize: 38, fontWeight: 700, color: "#9AA6C7" }}>{rtl(`${creatorName} מזמין אותך לליגה`)}</div>
          <div style={{ display: "flex", fontSize: 78, fontWeight: 800, color: "#FFD23F", lineHeight: 1.04 }}>{rtl(leagueName)}</div>
        </div>

        {/* hook */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", marginTop: 22, gap: 12 }}>
          <div style={{ display: "flex", fontSize: 46, fontWeight: 800, color: "#F6F8FF" }}>{rtl("מי הכי חד בחבר'ה? 🎯")}</div>
          <div style={{ display: "flex", fontSize: 34, fontWeight: 700, color: "#9AA6C7" }}>{rtl("מנחשים מה יקרה — ומגלים מי צדק")}</div>
        </div>

        {/* CTA chip */}
        <div style={{ display: "flex", marginTop: 24, background: "linear-gradient(135deg,#FFD23F,#FFB02E)", color: "#0a0e1f", fontSize: 34, fontWeight: 800, padding: "14px 38px", borderRadius: 999 }}>
          {rtl(members > 1 ? `כבר ${members} בפנים · הצטרפו עכשיו` : "הצטרפו עכשיו")}
        </div>
      </div>
    ),
    { ...size, fonts: await ogFonts(), headers: { "Cache-Control": "public, max-age=300" } },
  );
}
