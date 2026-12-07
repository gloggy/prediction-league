import { ImageResponse } from "next/og";

// Rendered on-demand (see app/icon.tsx). Matches the in-app <LogoMark>.
export const dynamic = "force-dynamic";
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%", height: "100%", display: "flex",
          alignItems: "center", justifyContent: "center",
          backgroundImage: "linear-gradient(135deg, #FFD23F 0%, #FF9F1C 100%)",
        }}
      >
        <div
          style={{
            display: "flex", width: 56, height: 108, marginTop: -16,
            borderRight: "22px solid #0A0E1F", borderBottom: "22px solid #0A0E1F",
            transform: "rotate(45deg)",
          }}
        />
      </div>
    ),
    size,
  );
}
