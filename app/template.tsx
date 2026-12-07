// A template (unlike a layout) re-mounts on every navigation, so wrapping the
// app here gives each new page a gentle fade-in. The animation is opacity-only
// on purpose: a transform here would establish a containing block for the fixed
// bottom nav and break its positioning.
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="animate-page-in">{children}</div>;
}
