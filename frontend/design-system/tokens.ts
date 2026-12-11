import source from "../../crm/static/crm/design-system/tokens.css?raw";

// Everything on the foundation pages is read from tokens.css, so the pages cannot drift from it.
const [lightBlock, darkBlock = ""] = source.split(/\n\.dark\s*\{/);

export interface Token {
  name: string;
  value: string;
  note: string;
}

function parse(block: string): Token[] {
  return [
    ...block.matchAll(
      /(--of-[a-z0-9-]+):\s*([^;]+);(?:[ \t]*\/\*\s*(.*?)\s*\*\/)?/g,
    ),
  ].map((match) => ({
    name: match[1],
    value: match[2].trim(),
    note: match[3] ?? "",
  }));
}

export const light = parse(lightBlock);
export const dark = parse(darkBlock.split("@font-face")[0]);

const lightMap = new Map(light.map((token) => [token.name, token.value]));
const darkMap = new Map(dark.map((token) => [token.name, token.value]));

/** Follows var() references down to the literal value. */
export function resolve(
  name: string,
  mode: "light" | "dark" = "light",
): string {
  let value =
    (mode === "dark" ? darkMap.get(name) : undefined) ??
    lightMap.get(name) ??
    "";
  for (let hop = 0; hop < 5; hop += 1) {
    const reference = value.match(/^var\((--of-[a-z0-9-]+)\)$/);
    if (!reference) break;
    value = lightMap.get(reference[1]) ?? "";
  }
  return value;
}

export const scales = ["sarang", "madu", "herbal", "bata"].map((scale) => ({
  scale,
  steps: light.filter((token) => token.name.startsWith(`--of-${scale}-`)),
}));

export const withPrefix = (prefix: string) =>
  light.filter((token) => token.name.startsWith(prefix));

/** Tokens that name a colour role: they carry a note and resolve to a hex value. */
export const roles = light.filter(
  (token) =>
    token.note &&
    !/-\d+$/.test(token.name) &&
    /^#[0-9a-f]{6}$/i.test(resolve(token.name)),
);

function luminance(hex: string) {
  const channel = (index: number) => {
    const value = parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}

/** WCAG contrast ratio between two tokens in one mode. */
export function contrast(
  foreground: string,
  background: string,
  mode: "light" | "dark",
) {
  const [a, b] = [
    luminance(resolve(foreground, mode)),
    luminance(resolve(background, mode)),
  ];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
