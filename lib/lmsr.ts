// Logarithmic Market Scoring Rule (Hanson's LMSR) — the automated market maker
// that prices the שוק התחזיות. Pure math, no I/O, so it runs identically on the
// server (authoritative) and the client (cost preview).
//
// q[i] = net shares outstanding of outcome i. b = liquidity/depth parameter
// (bigger b = deeper market, smaller price moves per share, but larger possible
// subsidy). Prices are a softmax over q/b and always sum to 1 — they ARE the
// market's implied probabilities. A share of the winning outcome settles at 1
// צ׳קל; losing shares settle at 0.

/** Cost function C(q) = b · ln(Σ exp(q_i / b)), via log-sum-exp for stability. */
export function lmsrCost(q: number[], b: number): number {
  const m = Math.max(...q);
  let s = 0;
  for (const x of q) s += Math.exp((x - m) / b);
  return m + b * Math.log(s);
}

/** Marginal prices p_i = exp(q_i/b) / Σ exp(q_j/b). Sum to 1; each in (0,1). */
export function lmsrPrices(q: number[], b: number): number[] {
  const m = Math.max(...q);
  const ex = q.map((x) => Math.exp((x - m) / b));
  const sum = ex.reduce((a, c) => a + c, 0);
  return ex.map((e) => e / sum);
}

/**
 * Cost (in צ׳קלים, real-valued) to move outcome `i` by `delta` shares. Positive
 * delta = buy (returns the price the trader pays); negative delta = sell
 * (returns a negative number — the proceeds). Slippage is built in: buying more
 * costs progressively more as the price rises.
 */
export function lmsrTradeCost(q: number[], i: number, delta: number, b: number): number {
  const q2 = q.slice();
  q2[i] += delta;
  return lmsrCost(q2, b) - lmsrCost(q, b);
}

/** Max the market maker can ever be down (its bounded loss / subsidy): b·ln(n). */
export function lmsrBoundedLoss(n: number, b: number): number {
  return b * Math.log(n);
}
