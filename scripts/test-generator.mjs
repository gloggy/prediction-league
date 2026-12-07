// Verifies the generation engine: live grounding (frankfurter + CoinGecko, no key)
// and the validator gate.  node scripts/test-generator.mjs
import { groundFx, groundCrypto, groundForCategory } from "./grounding.mjs";
import { validateTiming, validateUncertainty, validateThreshold, gradeCandidate } from "./question-rules.mjs";

let pass = 0, fail = 0;
const check = (name, cond, extra = "") => { (cond ? pass++ : fail++); console.log(`${cond ? "✓" : "✗"} ${name}${extra ? " — " + extra : ""}`); };

const DAY = 86_400_000;
const at = (ms) => new Date(Date.now() + ms).toISOString().slice(0, 16);
const YESNO = ["כן", "לא"];

// --- live grounding ---
const fx = await groundFx();
check("groundFx returns USD/ILS", fx && typeof fx.usdIls === "number", fx && `USD/ILS=${fx.usdIls}`);
const cr = await groundCrypto();
check("groundCrypto returns BTC", cr && typeof cr.btc === "number", cr && `BTC=$${cr.btc}`);
const g = await groundForCategory({ name_he: "שקל/דולר", slug: "fx" });
check("groundForCategory(fx) → domain fx", g && g.domain === "fx", g && g.factsText.split("\n")[1]);

// --- timing ---
check("timing: valid question passes", validateTiming({ text_he: "האם הדולר יעלה השבוע?", opens_at: at(-DAY), closes_at: at(2 * DAY), resolves_at: at(3 * DAY) }).ok);
check("timing: closes in past is dropped", !validateTiming({ text_he: "x", opens_at: at(-2 * DAY), closes_at: at(-DAY), resolves_at: at(DAY) }).ok);
check("timing: horizon mismatch dropped", !validateTiming({ text_he: "מי ינצח בסוף השבוע?", opens_at: at(0), closes_at: at(2 * DAY), resolves_at: at(30 * DAY) }).ok);
check("timing: auto-fixes resolves<closes", validateTiming({ text_he: "x ארוך מספיק", opens_at: at(0), closes_at: at(3 * DAY), resolves_at: at(DAY) }).ok);

// --- uncertainty ---
check("uncertainty: ~0.5 passes", validateUncertainty({ text_he: "שאלה טובה מספיק", options: YESNO, estimatedYesProbability: 0.55 }).ok);
check("uncertainty: 0.95 (obvious) dropped", !validateUncertainty({ text_he: "שאלה ברורה מדי", options: YESNO, estimatedYesProbability: 0.95 }).ok);

// --- threshold (vs live FX) ---
const cur = fx.usdIls;
check("threshold: near current passes", validateThreshold({ resolution_meta: JSON.stringify({ type: "fx", base: "USD", quote: "ILS", op: ">", value: +(cur + 0.01).toFixed(3) }) }, { usdIls: cur }).ok);
check("threshold: far-off dropped", !validateThreshold({ resolution_meta: JSON.stringify({ type: "fx", base: "USD", quote: "ILS", op: "<", value: +(cur * 0.8).toFixed(3) }) }, { usdIls: cur }).ok, `current=${cur}`);

// --- full grade ---
const good = gradeCandidate(
  { text_he: "האם שער הדולר יהיה מעל הרמה הנוכחית בסוף השבוע?", options: YESNO, opens_at: at(-DAY), closes_at: at(3 * DAY), resolves_at: at(4 * DAY), estimatedYesProbability: 0.5, resolution_meta: JSON.stringify({ type: "fx", base: "USD", quote: "ILS", op: ">", value: +(cur + 0.02).toFixed(3) }) },
  { values: { usdIls: cur } },
);
check("gradeCandidate: good FX question passes", good.ok, good.ok ? `score=${good.score.toFixed(2)}` : good.reason);

console.log(`\n${pass}/${pass + fail} passed.`);
process.exit(fail ? 1 : 0);
