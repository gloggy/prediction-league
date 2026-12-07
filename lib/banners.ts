// Preset profile banners — a decorative gradient shown behind the avatar on the
// profile. Users pick one from this set (no uploads in the alpha).
export interface Banner {
  id: string;
  name: string;
  gradient: string;
}

export const BANNERS: Banner[] = [
  { id: "gold", name: "זהב", gradient: "linear-gradient(120deg, #FFD23F 0%, #FF9F1C 100%)" },
  { id: "sunset", name: "שקיעה", gradient: "linear-gradient(120deg, #FF6B6B 0%, #FFD93D 100%)" },
  { id: "ocean", name: "ים", gradient: "linear-gradient(120deg, #2193B0 0%, #6DD5ED 100%)" },
  { id: "grape", name: "סגול", gradient: "linear-gradient(120deg, #7F7FD5 0%, #91EAE4 100%)" },
  { id: "forest", name: "יער", gradient: "linear-gradient(120deg, #11998E 0%, #38EF7D 100%)" },
  { id: "ember", name: "להבה", gradient: "linear-gradient(120deg, #F12711 0%, #F5AF19 100%)" },
  { id: "berry", name: "פטל", gradient: "linear-gradient(120deg, #EC008C 0%, #FC6767 100%)" },
  { id: "night", name: "לילה", gradient: "linear-gradient(120deg, #232526 0%, #414345 100%)" },
];

export const DEFAULT_BANNER = "gold";

export function bannerById(id: string | undefined | null): Banner {
  return BANNERS.find((b) => b.id === id) ?? BANNERS[0];
}
