// Deterministic resolvers — tried BEFORE the paid LLM+web call in
// agent-resolver.mjs. Each resolver settles questions it can decide from
// authoritative data (free, exact, and far more reliable than an LLM reading
// search snippets); it returns a decision or `null` to pass to the next one.
// The LLM+web path stays the universal fallback for everything they can't handle.
//
// A resolver is:  async (q) => decision | null
//   q        = { id, text_he, options:[{id,text_he}], category, categorySlug,
//                closes_at, resolves_at, is_market, resolution_meta }
//   decision = { action:"RESOLVE",  correctOptionId, evidence }        // settle now
//            | { action:"POSTPONE", postponeTo }                        // check later
//            | null                                                     // not mine → pass
//
// WHY this is the biggest reliability/cost win: a temperature or a coin price
// should be looked up from an API, not guessed by a model. Those questions then
// cost zero web-search calls and resolve exactly.
//
// The resolvers read a structured `resolution_meta` blob captured at GENERATION
// time (the creator agent emits {type, location/coin, metric, op, value, date}).
// A question with no/foreign meta just returns null here and falls through to the
// LLM, so this is safe and incremental. Both resolvers below are KEY-LESS
// (Open-Meteo, CoinGecko) — nothing to configure.

import { weatherResolver } from "./resolvers/weather.mjs";
import { cryptoResolver } from "./resolvers/crypto.mjs";
import { fxResolver } from "./resolvers/fx.mjs";

const RESOLVERS = [
  weatherResolver, // Open-Meteo    — weather yes/no questions (keyless)
  cryptoResolver, // CoinGecko     — crypto-price yes/no questions (keyless)
  fxResolver, // frankfurter.app — FX-rate yes/no questions (keyless)
];

/** Try each registered deterministic resolver in order; return the first
 * decision, or null if none can settle this question. Never throws. */
export async function tryDeterministic(q) {
  for (const resolver of RESOLVERS) {
    try {
      const decision = await resolver(q);
      if (decision) return decision;
    } catch (e) {
      console.error(`deterministic resolver ${resolver.name || "?"} failed:`, e.message);
    }
  }
  return null;
}
