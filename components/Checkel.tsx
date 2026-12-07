import Image from "next/image";

// The in-app currency icon — a "צ'קל" (check + שקל), the gold star coin. Drop it
// in wherever a coin amount is shown (replaces the old 🪙 emoji). Inside the
// usual `inline-flex items-center` rows it lines up automatically.
export function Checkel({ size = 18, className = "" }: { size?: number; className?: string }) {
  return (
    <Image
      src="/coins/checkel.png"
      alt="צ׳קל"
      width={size}
      height={size}
      className={`inline-block shrink-0 select-none ${className}`}
      priority={false}
    />
  );
}
