import type { Config } from "tailwindcss";

// Brand palette for "אמרתי לכם". Colors are driven by CSS variables (RGB
// channels) so the app can switch between dark (default) and light themes —
// see the :root / :root.light blocks in globals.css. The `<alpha-value>`
// placeholder keeps Tailwind's opacity modifiers (e.g. bg-brand/10) working.
const c = (v: string) => `rgb(var(${v}) / <alpha-value>)`;

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        ink: c("--ink"),
        surface: c("--surface"),
        "surface-2": c("--surface-2"),
        "surface-3": c("--surface-3"),
        brand: c("--brand"),
        "brand-2": c("--brand-2"),
        "brand-dim": c("--brand-dim"),
        correct: c("--correct"),
        wrong: c("--wrong"),
        info: c("--info"),
        fg: c("--fg"),
        muted: c("--muted"),
        faint: c("--faint"),
        line: c("--line"),
        "line-2": c("--line-2"),
      },
      fontFamily: {
        sans: ["var(--font-heebo)", "system-ui", "Segoe UI", "Arial", "sans-serif"],
      },
      borderRadius: {
        card: "1.25rem", // a touch rounder/warmer
        button: "0.95rem",
        hero: "1.5rem", // reserved for the 3 hero moments (HUD / reveal / podium)
        xl2: "1.4rem",
      },
      boxShadow: {
        // A hairline top-light + a deeper, softer drop = the "expensive glass"
        // depth premium apps have. Applied to every .card at once.
        card: "inset 0 1px 0 rgb(255 255 255 / .05), 0 2px 4px rgba(0,0,0,.22), 0 14px 34px -16px rgba(0,0,0,.5)",
        lift: "inset 0 1px 0 rgb(255 255 255 / .06), 0 22px 56px -22px rgba(0,0,0,.6)",
        pop: "inset 0 1px 0 rgb(255 255 255 / .06), 0 18px 50px -16px rgba(0,0,0,.55)",
        glow: "0 0 0 1px rgba(255,210,63,.25), 0 8px 30px -8px rgba(255,178,46,.35)",
        // Stronger gold halo for signature/winning moments (champion, CTA, podium).
        "glow-brand": "0 0 0 1px rgb(255 210 63 / .4), 0 12px 38px -10px rgb(255 178 46 / .45)",
        // Tactile "pressable key" lips — the button drops onto the lip on :active.
        press: "0 3px 0 rgb(var(--ink))",
        "press-brand": "0 3px 0 #C8881E",
      },
      backgroundImage: {
        // Glossy 3-stop gold so CTAs/the nav coin read as a game token, not a flat sweep.
        "brand-gradient": "linear-gradient(160deg, #FFE27A 0%, #FFD23F 45%, #FFB02E 100%)",
        // Subtle sheen for premium surfaces (HUD tiles, hero cards).
        "surface-sheen": "linear-gradient(180deg, rgb(255 255 255 / .04), transparent 38%)",
      },
      maxWidth: {
        content: "44rem",
        wide: "78rem",
      },
    },
  },
  plugins: [],
};
export default config;
