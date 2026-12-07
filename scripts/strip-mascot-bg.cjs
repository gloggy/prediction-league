// One-off: the mascot PNGs shipped with a baked solid light background (no alpha).
// Flood-fill the light, low-saturation background from the borders to transparent
// (the mascot's enclosed white parts are unreachable from the edge, so they stay),
// then resize to 512. Run: node scripts/strip-mascot-bg.cjs
const sharp = require("sharp");
const fs = require("fs");

const POSES = ["sad", "fire", "cheer", "wave", "coin"];

async function strip(name) {
  const src = `public/mascot/${name}.png`;
  const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H, channels: C } = info; // C === 4
  const N = W * H;
  const visited = new Uint8Array(N);

  const isBg = (idx) => {
    const i = idx * C;
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const mn = Math.min(r, g, b), mx = Math.max(r, g, b);
    return mn >= 200 && mx - mn <= 30; // light + near-gray (the baked background)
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
    .resize(512, 512, { fit: "inside" })
    .png({ compressionLevel: 9 })
    .toFile(`public/mascot/${name}.out.png`);
  fs.renameSync(`public/mascot/${name}.out.png`, src);
  console.log(name, "->", (fs.statSync(src).size / 1024 | 0) + "KB transparent");
}

(async () => { for (const p of POSES) await strip(p); })().catch((e) => { console.error(e); process.exit(1); });
