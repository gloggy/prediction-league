import { ImageResponse } from "next/og";

// Generated PWA / favicon icon (no binary asset to ship): the gold brand mark
// with an ink check, matching the in-app <LogoMark>. It keeps its rounded
// squircle shape but on a TRANSPARENT background (no dark #0A0E1F padding), so
// the corners are clear and the tab/favicon reads as the gold mark rather than
// a black tile. The check is drawn with CSS borders (satori-safe), no font.
// Rendered on-demand, not prerendered (see the @vercel/og Windows note below).
export const dynamic = "force-dynamic";
export const size = { width: 512, height: 512 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%", height: "100%", borderRadius: 116, display: "flex",
          alignItems: "center", justifyContent: "center",
          backgroundImage: "linear-gradient(135deg, #FFD23F 0%, #FF9F1C 100%)",
        }}
      >
        <div
          style={{
            display: "flex", width: 158, height: 306, marginTop: -44,
            borderRight: "60px solid #0A0E1F", borderBottom: "60px solid #0A0E1F",
            transform: "rotate(45deg)",
          }}
        />
      </div>
    ),
    size,
  );
}
