import Link from "next/link";
import { Checkel } from "./Checkel";
import type { Portfolio } from "@/lib/data";

// Header "תיק" (portfolio) tag — shows the live worth of all open positions and
// opens the full portfolio page (/market/portfolio), where each position links
// to its market for buying more or selling.
export function PortfolioButton({ portfolio }: { portfolio: Portfolio }) {
  return (
    <Link
      href="/market/portfolio"
      prefetch
      className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-info/30 bg-info/10 px-3 py-1 text-sm font-extrabold text-info transition-colors hover:bg-info/15"
      title="התיק שלי"
    >
      תיק <span className="tabular-nums">{portfolio.positionsValue}</span> <Checkel size={15} />
    </Link>
  );
}
