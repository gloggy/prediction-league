import { ImageResponse } from "next/og";
import { ogFonts } from "@/lib/og-fonts";
import { rtl } from "@/lib/og-rtl";
import { APP_NAME } from "@/lib/constants";

// Default branded banner shown when the main app link is shared anywhere.
export const alt = APP_NAME;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%", height: "100%", display: "flex", flexDirection: "column",
          alignItems: "flex-end", justifyContent: "center", background: "#0a0e1f",
          fontFamily: "Heebo", position: "relative", padding: 80, textAlign: "right",
        }}
      >
        <div style={{ position: "absolute", top: -240, left: -180, width: 720, height: 720, borderRadius: 720, background: "#FFD23F", opacity: 0.16, display: "flex" }} />
        <div style={{ position: "absolute", bottom: -280, right: -200, width: 640, height: 640, borderRadius: 640, background: "#FFB02E", opacity: 0.10, display: "flex" }} />

        <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
          <div style={{ width: 96, height: 96, borderRadius: 26, background: "linear-gradient(135deg,#FFD23F,#FFB02E)", display: "flex", alignItems: "center", justifyContent: "center", color: "#0a0e1f", fontSize: 64, fontWeight: 800 }}>א</div>
          <div style={{ display: "flex", fontSize: 96, fontWeight: 800, color: "#FFD23F" }}>{rtl(APP_NAME)}</div>
          <div style={{ display: "flex", fontSize: 88 }}>👑</div>
        </div>

        <div style={{ display: "flex", fontSize: 52, fontWeight: 800, color: "#F6F8FF", marginTop: 44 }}>
          {rtl("משחק הניחושים של החבר'ה 🎯")}
        </div>
        <div style={{ display: "flex", fontSize: 36, fontWeight: 700, color: "#9AA6C7", marginTop: 14 }}>
          {rtl("חוזים מה יקרה במציאות · צוברים נקודות · מי הכי חד מנצח")}
        </div>

        <div style={{ display: "flex", marginTop: 46, background: "linear-gradient(135deg,#FFD23F,#FFB02E)", color: "#0a0e1f", fontSize: 38, fontWeight: 800, padding: "18px 44px", borderRadius: 999 }}>
          {rtl("תחזיות יומיות · רצף 🔥 · פרסים")}
        </div>
      </div>
    ),
    { ...size, fonts: await ogFonts(), headers: { "Cache-Control": "public, max-age=3600" } },
  );
}
