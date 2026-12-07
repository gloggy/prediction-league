import { APP_NAME } from "@/lib/constants";

// Brand mark for "אמרתי לכם": a gold speech bubble with a check — "I said it,
// and I was right". Pure SVG so it's crisp at any size and needs no asset.
export function LogoMark({ size = 36, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="amartiGold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFD23F" />
          <stop offset="1" stopColor="#FF9F1C" />
        </linearGradient>
      </defs>
      {/* speech-bubble body + tail */}
      <path d="M14 33 L10.5 43 L22.5 35 Z" fill="url(#amartiGold)" />
      <rect x="4" y="5" width="40" height="33" rx="12" fill="url(#amartiGold)" />
      {/* check */}
      <path
        d="M14.5 21.5 l6.5 6.5 L34 15.5"
        stroke="#0A0E1F"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// Mark + wordmark lockup.
export function Logo({ size = 34, className }: { size?: number; className?: string }) {
  return (
    <span className={`flex items-center gap-2.5 ${className ?? ""}`}>
      <LogoMark size={size} />
      <span className="text-lg font-extrabold tracking-tight">{APP_NAME}</span>
    </span>
  );
}
