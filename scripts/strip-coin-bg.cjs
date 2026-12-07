// One-off: the coin PNGs shipped with a baked white background (no alpha).
// Flood-fill the light, low-saturation background in from the borders to
// transparent — the white star/diamonds enclosed by gold are unreachable from
// the edge, so they survive — then resize. Run: node scripts/strip-coin-bg.cjs
const sharp = require("sharp");

const JOBS = [
  { src: "C:/Users/user/Downloads/ChatGPT Image Jun 10, 2026, 07_58_29 AM.png", out: "public/coins/checkel.png", size: 256 },
  { src: "C:/Users/user/Downloads/ChatGPT Image Jun 10, 2026, 07_58_33 AM.png", out: "public/coins/checkels-pile.png", size: 480 },
];

async function strip({ src, out, size }) {
  const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H, channels: C } = info;
  const N = W * H;
  const visited = new Uint8Array(N);

  const isBg = (idx) => {
    const i = idx * C;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const mn = Math.min(r, g, b), mx = Math.max(r, g, b);
    return mn >= 190 && mx - mn <= 42; // light + near-gray (white bg + soft shadow/halo)
  };

  const queue = new Int32Array(N);
  let tail = 0, head = 0;
  const seed = (idx) => { if (!visited[idx] && isBg(idx)) { visited[idx] = 1; data[idx * C + 3] = 0; queue[tail++] = idx; } };

  for (let x = 0; x < W; x++) { seed(x); seed((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { seed(y * W); seed(y * W + (W - 1)); }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % W, y = (idx / W) | 0;
    if (x > 0) seed(idx - 1);
    if (x < W - 1) seed(idx + 1);
    if (y > 0) seed(idx - W);
    if (y < H - 1) seed(idx + W);
  }

  await sharp(Buffer.from(data), { raw: { width: W, height: H, channels: C } })
    .resize(size, size, { fit: "inside" })
    .png({ compressionLevel: 9 })
    .toFile(out);
  console.log(out, "done");
}

(async () => { for (const j of JOBS) await strip(j); })().catch((e) => { console.error(e); process.exit(1); });
