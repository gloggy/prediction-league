// The fixed palette of opinion-wall reactions. Client-safe (plain strings), so
// both the picker UI and the server validation import it — the server only ever
// stores an emoji from this allowlist.
export const OPINION_REACTIONS = ["❤️", "🔥", "😂", "😮", "👏"] as const;
export type OpinionReaction = (typeof OPINION_REACTIONS)[number];

export function isOpinionReaction(x: string): x is OpinionReaction {
  return (OPINION_REACTIONS as readonly string[]).includes(x);
}

export const DEFAULT_REACTION: OpinionReaction = "❤️";
