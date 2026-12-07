import { fetchJson } from "./resolvers/util.mjs";

// Grounding for question GENERATION — fetch the CURRENT real value for numeric
// domains (all keyless), so the model picks thresholds *near* reality instead of
// inventing detached ones ("USD < 3.60" when it's really 3.71). Returns a short
// facts string injected into the prompt + structured values for threshold checks.

/** USD/ILS and EUR/ILS spot, via frankfurter.app (ECB data, free, no key). */
export async function groundFx() {
  const [usd, eur] = await Promise.all([
    fetchJson("https://api.frankfurter.app/latest?from=USD&to=ILS"),
    fetchJson("https://api.frankfurter.app/latest?from=EUR&to=ILS"),
  ]);
  const usdIls = usd?.rates?.ILS, eurIls = eur?.rates?.ILS;
  if (usdIls == null) return null;
  return { usdIls, eurIls, date: usd?.date };
}

/** BTC & ETH spot in USD, via CoinGecko (free, no key). */
export async function groundCrypto() {
  const d = await fetchJson("https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum&vs_currencies=usd");
  const btc = d?.bitcoin?.usd, eth = d?.ethereum?.usd;
  if (btc == null) return null;
  return { btc, eth };
}

const has = (s, words) => words.some((w) => (s || "").toLowerCase().includes(w.toLowerCase()));

/** Pick the grounding domain from a category's name/slug and fetch it. Returns
 * { domain, factsText, values } or null (no numeric grounding for this category —
 * the model falls back to its web tool). */
export async function groundForCategory(cat) {
  const tag = `${cat?.name_he ?? ""} ${cat?.slug ?? ""}`;

  if (has(tag, ["דולר", "שקל", "מטבע", "forex", "currency", "fx", "שער"])) {
    const fx = await groundFx();
    if (!fx) return null;
    const factsText =
      `CURRENT REALITY (use these exact values — do NOT invent):\n` +
      `- USD/ILS = ${fx.usdIls}${fx.eurIls != null ? `, EUR/ILS = ${fx.eurIls}` : ""} (as of ${fx.date}).\n` +
      `- Any numeric threshold MUST be within ~5% of the current rate, so the outcome is a real coin-flip.`;
    return { domain: "fx", factsText, values: { usdIls: fx.usdIls, eurIls: fx.eurIls }, metaCoinOrPair: "USD/ILS" };
  }

  if (has(tag, ["קריפטו", "crypto", "ביטקוין", "bitcoin", "מטבעות דיגיטלי", "btc", "eth"])) {
    const c = await groundCrypto();
    if (!c) return null;
    const factsText =
      `CURRENT REALITY (use these exact values — do NOT invent):\n` +
      `- Bitcoin = $${c.btc}, Ethereum = $${c.eth} (live).\n` +
      `- Any numeric threshold MUST be within ~30% of the current price.`;
    return { domain: "crypto", factsText, values: { btc: c.btc, eth: c.eth } };
  }

  return null;
}
