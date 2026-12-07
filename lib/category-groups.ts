// Theme grouping for the category picker, so creating/editing a league shows
// categories in logical, ordered rows instead of a single jumbled wrap.
// Membership + order are driven by an explicit slug list per group (so the
// picker matches the product spec exactly); a keyword fallback catches any
// admin-added category, and anything still unmatched lands in "כללי".
// Display-only — never affects scoring or storage.

interface GroupDef {
  key: string;
  label: string; // row heading (Hebrew)
  slugs: string[]; // ordered — defines membership AND the order within the row
  kw: string[]; // fallback keywords (matched against name + slug) for new categories
}

// Order here = order of the rows on screen. Keep "general" last so themed rows win.
const GROUPS: GroupDef[] = [
  {
    key: "sport",
    label: "ספורט",
    slugs: ["israeli_football", "nba", "euroleague", "mundial", "champions_league", "tennis"],
    kw: ["כדורגל", "כדורסל", "nba", "מונדיאל", "ספורט", "טניס", "אלופות", "ליגה", "יורוליג"],
  },
  {
    key: "finance",
    label: "כלכלה",
    slugs: ["dollar", "economy", "us_stocks"],
    kw: ["כלכל", "דולר", "שקל", "מניות", "מדד", "בורסה", "ריבית", "אינפלציה", "ביטקוין", "קריפטו"],
  },
  {
    key: "news",
    label: "חדשות ופוליטיקה",
    slugs: ["news", "geopolitics", "israeli_politics", "elections"],
    kw: ["חדשות", "פוליטי", "ביטחון", "גיאופוליטי", "בחירות", "סקר", "ממשלה", "מלחמה", "כנסת"],
  },
  {
    key: "entertainment",
    label: "בידור וריאליטי",
    slugs: ["big_brother", "movies_series", "tv"],
    kw: ["האח הגדול", "ריאליטי", "בידור", "קולנוע", "סדרות", "סרט", "טלוויזי", "מוזיק", "סלב", "אירוויזיון"],
  },
  {
    key: "general",
    label: "כללי",
    slugs: ["hot", "this_or_that", "league_questions", "weather", "lifestyle", "ai", "public_transport"],
    kw: ["חמות", "חם", "זה או זה", "שאלות ליגה", "מזג", "אוויר", "יומיום", "לייף", "בינה", "מלאכות", "תחבורה", "כללי"],
  },
];

function groupKeyFor(slug: string, name: string): string {
  const s = (slug || "").toLowerCase();
  const n = (name || "").toLowerCase();
  for (const g of GROUPS) {
    if (g.slugs.includes(s)) return g.key;
    if (g.kw.some((k) => n.includes(k.toLowerCase()) || s.includes(k.toLowerCase()))) return g.key;
  }
  return "general"; // catch-all (general is itself a defined group)
}

/**
 * Bucket categories into ordered, labeled rows. Within each row, items follow
 * the group's explicit slug order; anything matched only by keyword sorts after,
 * in input order. Empty rows are dropped.
 */
export function groupCategories<T extends { slug: string; name_he: string }>(
  cats: T[],
): { key: string; label: string; items: T[] }[] {
  const buckets = new Map<string, T[]>();
  for (const c of cats) {
    const key = groupKeyFor(c.slug, c.name_he);
    (buckets.get(key) ?? buckets.set(key, []).get(key)!).push(c);
  }
  const out: { key: string; label: string; items: T[] }[] = [];
  for (const g of GROUPS) {
    const items = buckets.get(g.key);
    if (!items || !items.length) continue;
    const rank = (slug: string) => {
      const i = g.slugs.indexOf((slug || "").toLowerCase());
      return i < 0 ? Number.MAX_SAFE_INTEGER : i;
    };
    items.sort((a, b) => rank(a.slug) - rank(b.slug));
    out.push({ key: g.key, label: g.label, items });
  }
  return out;
}
