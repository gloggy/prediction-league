import { ImageResponse } from "next/og";
import { getUser } from "@/lib/data";
import { ogFonts } from "@/lib/og-fonts";
import { APP_NAME } from "@/lib/constants";

// 1080x1080 streak-milestone share card — fire theme.
// (Dynamic; not prerendered — see app/icon.tsx for the @vercel/og note.)
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { userId: string } }) {
  const user = await getUser(params.userId);
  if (!user) return new Response("not found", { status: 404 });
  const n = user.current_streak;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%", height: "100%", display: "flex", flexDirection: "column",
          alignItems: "center", justifyContent: "center", gap: 20, padding: 80,
          background: "#0a0e1f", fontFamily: "Heebo", position: "relative",
        }}
      >
        <div
          style={{
            position: "absolute", top: -160, left: -120, width: 620, height: 620,
            borderRadius: 620, background: "#FB923C", opacity: 0.18, display: "flex",
          }}
        />
        <div
          style={{
            position: "absolute", bottom: -200, right: -140, width: 520, height: 520,
            borderRadius: 520, background: "#F87171", opacity: 0.12, display: "flex",
          }}
        />
        <div style={{ display: "flex", fontSize: 300, lineHeight: 1 }}>🔥</div>
        <div style={{ display: "flex", direction: "rtl", fontSize: 170, fontWeight: 800, color: "#FB923C", lineHeight: 1 }}>
          {n} ימים
        </div>
        <div style={{ display: "flex", direction: "rtl", fontSize: 56, fontWeight: 700, color: "#F6F8FF" }}>
          רצף יומי 🔥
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
          <div style={{ display: "flex", direction: "rtl", fontSize: 46, fontWeight: 800, color: "#F6F8FF" }}>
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
