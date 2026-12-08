/** GTQ formatting: Q25.00 regardless of locale (amounts are integer cents). */
export function formatQ(cents: number | bigint | null | undefined): string {
  if (cents === null || cents === undefined) return "—";
  const n = Number(cents);
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n);
  const units = Math.floor(abs / 100);
  const dec = String(abs % 100).padStart(2, "0");
  return `${sign}Q${units.toLocaleString("en-US")}.${dec}`;
}

/** Parses "25", "25.5", "Q25.50" into cents; returns null when invalid. */
export function parseQ(input: string): number | null {
  const s = input.replace(/[Qq,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [u, d = ""] = s.split(".");
  return Number(u) * 100 + Number(d.padEnd(2, "0"));
}
