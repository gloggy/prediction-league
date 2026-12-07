// Lightweight, free content moderation — no external API, no spend. Screens
// user-written text (opinion posts, manager polls) for profanity/abuse in Hebrew
// and English, with normalization that defeats the common evasions (niqqud,
// l33t, stretched letters, spaced-out letters).
//
// It's deliberately conservative: it blocks clear vulgarity/insults and lets
// ambiguous words through, so benign posts aren't wrongly rejected. The word
// lists are easy to extend, and this can later be swapped for an AI moderator.

// Hebrew: matched as substrings (Hebrew has no case). Curated to clearly vulgar
// terms/phrases that are unlikely to appear inside benign words. Each entry is
// also checked against a "compacted" form (spaces/punctuation removed) so
// "ש ר מ ו ט ה" is caught too.
const HE_BAD = [
  "שרמוטה", "שרמוטות",
  "בן זונה", "בנזונה", "בן-זונה", "בת זונה", "בתזונה", "בני זונות",
  "כוס אמק", "כוסאמק", "כוסאמכ", "כוס אמא", "כוסאמא", "כוס עמק", "כוסעמק", "כוסאמאשך", "כוסאמאשק",
  "זיון", "זיונים", "מזדיין", "מזדיינת", "תזדיין", "תזדייני", "להזדיין", "מזיין", "תזיין", "יזדיין",
  "מניאק", "מנייאק", "מניאקים", "מניאקית",
  "חרא", "חארא",
  "מטומטם", "מטומטמת", "מטומטמים",
  "אידיוט", "אידיוטית", "אידיוטים",
  "דביל", "דבילית", "דבילים",
  "פדופיל",
  "נאצי", "נאצים", "נאצית", // blocked by request (used as an insult); may also
                            // catch the word in legitimate history talk.
  // Note: still NOT blocking "כלבה" (also "her dog") — too many false positives.
];

// English: whole-word matches (so "class" never trips "ass"). Short words
// (<4 chars) are only matched on word boundaries; longer ones are also caught in
// the compacted form ("f u c k" → "fuck").
const EN_BAD = [
  "fuck", "fucker", "fucking", "motherfucker", "shit", "bullshit", "bitch", "asshole",
  "ass", "dick", "cunt", "bastard", "whore", "slut", "faggot", "fag", "nigger", "nigga",
  "pussy", "cock", "douche", "retard", "wanker", "twat", "prick",
];

const NIQQUD = /[֑-ׇ]/g; // Hebrew vowel points / cantillation
const LEET: Record<string, string> = { "@": "a", "4": "a", "3": "e", "1": "i", "0": "o", "$": "s", "5": "s", "7": "t" };

/** Lowercase, strip niqqud, undo simple l33t, and collapse stretched letters. */
function normalize(text: string): string {
  let s = text.toLowerCase().replace(NIQQUD, "");
  s = s.replace(/[@43105$7]/g, (c) => LEET[c] ?? c);
  s = s.replace(/(.)\1{2,}/g, "$1"); // "soooo" → "so", "fuuuck" → "fuck"
  return s;
}

/** Letters only (latin + Hebrew) — defeats spacing/punctuation between letters. */
function compact(norm: string): string {
  return norm.replace(/[^a-zא-ת]/g, "");
}

export interface ScreenResult {
  ok: boolean;
  reason?: "profanity" | "empty" | "too_long";
}

/** Screen a piece of user text. ok=false → don't store it. */
export function screenText(text: string, { maxLen = 280 } = {}): ScreenResult {
  const trimmed = text.trim();
  if (trimmed.length < 2) return { ok: false, reason: "empty" };
  if (trimmed.length > maxLen) return { ok: false, reason: "too_long" };

  const n = normalize(trimmed);
  const c = compact(n);

  for (const w of HE_BAD) {
    if (n.includes(w) || c.includes(w.replace(/[\s-]/g, ""))) return { ok: false, reason: "profanity" };
  }
  for (const w of EN_BAD) {
    const boundary = new RegExp(`(?:^|[^a-z])${w}(?:[^a-z]|$)`);
    if (boundary.test(n)) return { ok: false, reason: "profanity" };
    // Compacted match catches separator evasions ("f u c k" → "fuck"), but only
    // when separators were actually removed — otherwise it's the same word the
    // boundary check already cleared, so "cockpit"/"shitake"/"Scunthorpe" pass.
    if (w.length >= 4 && c.includes(w) && !n.includes(w)) return { ok: false, reason: "profanity" };
  }
  return { ok: true };
}

/** Convenience boolean. */
export function isClean(text: string): boolean {
  return screenText(text).ok;
}
