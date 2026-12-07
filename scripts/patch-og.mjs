// Windows fix for next/og (@vercel/og). The vendored module loads its font +
// wasm with `fileURLToPath(path.join(import.meta.url, "../file"))`. On Windows
// path.join mangles the file:// URL ("\\file:\\C:\\...") and fileURLToPath
// throws ERR_INVALID_URL, so every ImageResponse (the share card, the icons)
// 500s. The correct way to resolve a sibling of a module URL is
// `new URL("../file", import.meta.url)`. This rewrites those three calls.
//
// Idempotent. Runs automatically via the "postinstall" script so it survives
// `npm install`. This is a local-dev workaround; on Vercel/Linux the original
// code path works and the patch is a harmless no-op-equivalent improvement.

import fs from "node:fs";
import path from "node:path";

const target = path.join(
  process.cwd(),
  "node_modules/next/dist/compiled/@vercel/og/index.node.js",
);

if (!fs.existsSync(target)) {
  console.log("[patch-og] @vercel/og not found, skipping.");
  process.exit(0);
}

const src = fs.readFileSync(target, "utf8");
// The vendored code is `join(import.meta.url, "../x")`. With path.join the URL
// string is treated as a path and "../" pops the filename (index.node.js),
// landing on the sibling `@vercel/og/x`. To reproduce that with new URL — which
// resolves relative to the file's *directory* — the prefix must be "./", not
// "../" (otherwise we'd go up to `@vercel/x`, which doesn't exist).
const patched = src
  // Fresh install: rewrite join(...) form straight to the correct "./x".
  .replace(
    /join\(import\.meta\.url,\s*"\.\.\/([^"]+)"\)/g,
    'new URL("./$1", import.meta.url)',
  )
  // Repair an earlier over-eager patch that produced the wrong "../x" form.
  .replace(
    /new URL\("\.\.\/(noto-sans-v27-latin-regular\.ttf|yoga\.wasm|resvg\.wasm)",\s*import\.meta\.url\)/g,
    'new URL("./$1", import.meta.url)',
  );

if (patched === src) {
  console.log("[patch-og] already patched (or pattern not present).");
} else {
  fs.writeFileSync(target, patched, "utf8");
  console.log("[patch-og] patched next/og for Windows file:// resolution.");
}
