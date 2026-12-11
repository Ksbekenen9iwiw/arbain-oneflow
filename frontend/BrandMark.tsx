import type { SVGProps } from "react";

/** OneFlow mark, Tiga Sel: one cell each for Sales, Gudang and Manajer. */
export function BrandMark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 48 48"
      strokeWidth={2.6}
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <polygon
        points="24,5.4 32.31,10.2 32.31,19.8 24,24.6 15.69,19.8 15.69,10.2"
        fill="var(--color-role-sales)"
        stroke="var(--color-role-sales)"
      />
      <polygon
        points="13.75,23.15 22.06,27.95 22.06,37.55 13.75,42.35 5.44,37.55 5.44,27.95"
        fill="var(--color-role-gudang)"
        stroke="var(--color-role-gudang)"
      />
      <polygon
        points="34.25,23.15 42.56,27.95 42.56,37.55 34.25,42.35 25.94,37.55 25.94,27.95"
        fill="var(--color-role-manajer)"
        stroke="var(--color-role-manajer)"
      />
    </svg>
  );
}

/** Empty-state illustration: a small honeycomb cluster with one filled cell. */
export function HoneycombArt({
  tone = "accent",
}: {
  tone?: "accent" | "success";
}) {
  const cell = "M0 -13 11.26 -6.5v13L0 13-11.26 6.5v-13z";
  const fill =
    tone === "success" ? "var(--color-icon-green)" : "var(--color-accent)";
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 72 60"
      width="72"
      height="60"
      fill="none"
      stroke="var(--color-border-emphasized)"
      strokeWidth={1.5}
      strokeLinejoin="round"
      aria-hidden="true"
      data-honeycomb
    >
      <path d={cell} transform="translate(24.5 17)" />
      <path d={cell} transform="translate(47.5 17)" />
      <path
        d={cell}
        transform="translate(36 37)"
        fill={fill}
        fillOpacity={0.18}
        stroke={fill}
      />
      <path d={cell} transform="translate(13 37)" strokeOpacity={0.5} />
      <path d={cell} transform="translate(59 37)" strokeOpacity={0.5} />
      {tone === "success" ? (
        <path
          d="m31 37 3.5 3.5 6.5-7"
          stroke={fill}
          strokeWidth={2}
          strokeLinecap="round"
        />
      ) : null}
    </svg>
  );
}
