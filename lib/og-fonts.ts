// Heebo (Hebrew + Latin subsets, 3 weights) for next/og share cards + the invite
// banner. Fetched from the jsdelivr CDN and cached in-memory per lambda. Reading
// from public/ via fs is unreliable on Vercel (public assets aren't traced into
// serverless functions), which is why the local-file version never rendered.
// (satori supports ttf/otf/woff — not woff2.)
const CDN = "https://cdn.jsdelivr.net/npm/@fontsource/heebo@5/files";

type OgFont = { name: string; data: ArrayBuffer; weight: 400 | 700 | 800; style: "normal" };

let cache: OgFont[] | null = null;

async function fetchFont(file: string): Promise<ArrayBuffer> {
  const res = await fetch(`${CDN}/${file}`, { cache: "force-cache" });
  if (!res.ok) throw new Error(`og font fetch failed: ${file} → ${res.status}`);
  return res.arrayBuffer();
}

export async function ogFonts(): Promise<OgFont[]> {
  if (cache) return cache;
  const [h4, l4, h7, l7, h8, l8] = await Promise.all([
    fetchFont("heebo-hebrew-400-normal.woff"),
    fetchFont("heebo-latin-400-normal.woff"),
    fetchFont("heebo-hebrew-700-normal.woff"),
    fetchFont("heebo-latin-700-normal.woff"),
    fetchFont("heebo-hebrew-800-normal.woff"),
    fetchFont("heebo-latin-800-normal.woff"),
  ]);
  cache = [
    { name: "Heebo", data: h4, weight: 400, style: "normal" },
    { name: "Heebo", data: l4, weight: 400, style: "normal" },
    { name: "Heebo", data: h7, weight: 700, style: "normal" },
    { name: "Heebo", data: l7, weight: 700, style: "normal" },
    { name: "Heebo", data: h8, weight: 800, style: "normal" },
    { name: "Heebo", data: l8, weight: 800, style: "normal" },
  ];
  return cache;
}
