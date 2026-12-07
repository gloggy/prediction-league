// Avatar: a chosen emoji "logo" on the user's color, or their initials.
export function Avatar({
  name,
  color,
  size = 40,
  icon,
}: {
  name: string;
  color: string;
  size?: number;
  icon?: string;
}) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("");
  return (
    <div
      className="flex shrink-0 select-none items-center justify-center rounded-full font-extrabold"
      style={{
        width: size,
        height: size,
        background: color,
        color: "#0A0E1F",
        fontSize: icon ? size * 0.56 : size * 0.42,
        lineHeight: 1,
      }}
    >
      {icon || initials}
    </div>
  );
}
