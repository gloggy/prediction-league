// A set of "cool logos" — emoji avatars a user can pick instead of their
// initials. Shown everywhere their avatar appears (nav, leaderboards, profile).
export const AVATAR_ICONS = [
  "🦁", "🐉", "🦅", "🐺", "🦊", "🦈", "🐯", "🦂",
  "🔥", "⚡", "🎯", "👑", "🚀", "💎", "🏆", "🛡️",
  "⚽", "🏀", "🎲", "🃏", "🌟", "🤖", "👾", "🦾",
];

export function isAvatarIcon(icon: string | undefined | null): boolean {
  return !!icon && AVATAR_ICONS.includes(icon);
}
