import { fetchJson, compare, pickYesNo } from "./util.mjs";

// Crypto-price resolver — CoinGecko (free, NO API key). Resolves binary yes/no
// price questions ("האם הביטקוין יעבור 100K$ עד סוף החודש?") from structured
// resolution_meta:
//   { type:"crypto_price", coin:"bitcoin", currency:"usd",
//     op:">"|">="|"<"|"<="|"=="|"!=", value:number, date?:"2026-07-01" }
// date omitted/in the future → uses the live price; a past date → that day's
// close (CoinGecko /history). Returns RESOLVE, or null to fall through to the LLM.

const COIN = {
  btc: "bitcoin", bitcoin: "bitcoin", ביטקוין: "bitcoin",
  eth: "ethereum", ethereum: "ethereum",
  sol: "solana", solana: "solana",
  doge: "dogecoin", dogecoin: "dogecoin",
  bnb: "binancecoin", xrp: "ripple", ada: "cardano",
};

export async function cryptoResolver(q) {
  const m = q.resolution_meta;
  if (!m || m.type !== "crypto_price" || !m.coin || m.op == null || m.value == null) return null;
  const id = COIN[String(m.coin).toLowerCase()] ?? String(m.coin).toLowerCase();
  const cur = String(m.currency ?? "usd").toLowerCase();
  const date = m.date ? String(m.date).slice(0, 10) : null;
  const today = new Date().toISOString().slice(0, 10);

  let price = null;
  if (date && date < today) {
    const [y, mo, d] = date.split("-");
    const data = await fetchJson(`https://api.coingecko.com/api/v3/coins/${id}/history?date=${d}-${mo}-${y}&localization=false`);
    price = data?.market_data?.current_price?.[cur];
  } else {
    const data = await fetchJson(`https://api.coingecko.com/api/v3/simple/price?ids=${id}&vs_currencies=${cur}`);
    price = data?.[id]?.[cur];
  }
  if (price == null) return null;

  const outcome = compare(price, m.op, m.value);
  const opt = pickYesNo(q.options, outcome);
  if (!opt) return null;
  return {
    action: "RESOLVE",
    correctOptionId: opt.id,
    evidence: `CoinGecko · ${id} ${date ?? "now"}: ${price} ${cur} (${m.op}${m.value} → ${outcome ? "כן" : "לא"})`,
  };
}
