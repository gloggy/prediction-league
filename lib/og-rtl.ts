// next/og (satori) does NOT implement the Unicode bidi algorithm, so Hebrew
// renders in the wrong visual order. We pre-compute the visual order ourselves —
// reverse the string but keep runs of LTR characters (digits, Latin) intact —
// and then lay it out left-to-right. Emojis are single code points (Array.from
// keeps surrogate pairs together) and land in their correct logical position.
export function rtl(s: string): string {
  const chars = Array.from(s);
  const out: string[] = [];
  const isLtr = (c: string) => /[A-Za-z0-9]/.test(c);
  let i = 0;
  while (i < chars.length) {
    if (isLtr(chars[i])) {
      let j = i;
      while (j < chars.length && isLtr(chars[j])) j++;
      out.push(chars.slice(i, j).join("")); // keep an LTR run (e.g. "12", "NBA") intact
      i = j;
    } else {
      out.push(chars[i]);
      i++;
    }
  }
  return out.reverse().join("");
}
