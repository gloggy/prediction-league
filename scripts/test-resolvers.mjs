// Live smoke test for the keyless deterministic resolvers. Hits the real
// Open-Meteo / CoinGecko APIs (no key) and prints each verdict.
//   node scripts/test-resolvers.mjs
import { weatherResolver } from "./resolvers/weather.mjs";
import { cryptoResolver } from "./resolvers/crypto.mjs";

const YESNO = [{ id: "o1", text_he: "כן" }, { id: "o2", text_he: "לא" }];
const q = (meta, options = YESNO) => ({ id: "t", text_he: "test", options, resolution_meta: meta });
const past = new Date(Date.now() - 20 * 86400_000).toISOString().slice(0, 10); // ~20d ago (archive has it)

let pass = 0, fail = 0;
async function check(name, decision, expectOptId) {
  const ok = decision && decision.action === "RESOLVE" && (!expectOptId || decision.correctOptionId === expectOptId);
  console.log(`${ok ? "✓" : "✗"} ${name}: ${JSON.stringify(decision)}`);
  ok ? pass++ : fail++;
}

// Weather (Tel Aviv, ~20 days ago) — max temp was certainly > 0°C → "כן".
await check("weather temp_max>0 → כן",
  await weatherResolver(q({ type: "weather", location: "Tel Aviv", date: past, metric: "temp_max", op: ">", value: 0 })), "o1");
// Weather — max temp < 0°C is false → "לא".
await check("weather temp_max<0 → לא",
  await weatherResolver(q({ type: "weather", location: "Tel Aviv", date: past, metric: "temp_max", op: "<", value: 0 })), "o2");
// Crypto — BTC live price > $1 → "כן".
await check("crypto btc>1 → כן",
  await cryptoResolver(q({ type: "crypto_price", coin: "bitcoin", op: ">", value: 1 })), "o1");
// Crypto — BTC live price < $1 → "לא".
await check("crypto btc<1 → לא",
  await cryptoResolver(q({ type: "crypto_price", coin: "bitcoin", op: "<", value: 1 })), "o2");
// Guard — non-yes/no options must NOT auto-resolve (falls through to LLM).
await check("crypto non-binary → null (pass to LLM)",
  await cryptoResolver(q({ type: "crypto_price", coin: "bitcoin", op: ">", value: 1 }, [{ id: "a", text_he: "מעל 50K" }, { id: "b", text_he: "מתחת ל-50K" }])) === null ? { action: "RESOLVE", correctOptionId: null, note: "got null as expected" } : { action: "BAD" });

console.log(`\n${pass}/${pass + fail} passed.`);
process.exit(fail ? 1 : 0);
