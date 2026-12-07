// One-tap category bundles for the create-league screen, so players don't have
// to assemble a good mix by hand. Each set stays within the 3-6 range. Referenced
// by slug; the picker resolves them to ids against the live category list, so a
// slug that doesn't exist yet is simply skipped.
export interface LeaguePreset {
  label: string;
  emoji: string;
  slugs: string[];
}

export const LEAGUE_PRESETS: LeaguePreset[] = [
  { label: "ספורט", emoji: "🏀", slugs: ["israeli_football", "nba", "euroleague", "champions_league"] },
  { label: "חדשות וכלכלה", emoji: "📰", slugs: ["news", "geopolitics", "economy", "dollar"] },
  { label: "בידור וריאליטי", emoji: "🎬", slugs: ["big_brother", "movies_series", "tv"] },
  { label: "מבחר מאוזן", emoji: "🎲", slugs: ["israeli_football", "news", "economy", "weather", "hot"] },
];
