// Both counts refer to the original placement, before returns or new deliveries.
export function complementaryCount(previous: number, input: string | boolean) {
  const raw = String(input).trim();
  if (!/^\d+$/.test(raw)) return "";
  const count = Number(raw);
  return count <= previous ? String(previous - count) : "";
}
