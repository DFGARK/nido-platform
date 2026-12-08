import { describe, expect, it } from "vitest";
import { csvCell, toCsv } from "@/lib/csv";

describe("csvCell (formula injection, CWE-1236)", () => {
  it.each(["=SUM(A1)", "+1", "-2+3", "@cmd", "\tx", "\rx"])("neutralizes %j", (v) => {
    expect(csvCell(v).replace(/^"|"$/g, "").startsWith("'")).toBe(true);
  });
  it("keeps numbers numeric, including negatives", () => {
    expect(csvCell(-1500)).toBe("-1500");
    expect(csvCell(42)).toBe("42");
  });
  it("quotes separators, quotes and newlines", () => {
    expect(csvCell('Café "Nido", zona 1')).toBe('"Café ""Nido"", zona 1"');
    expect(csvCell("a\nb")).toBe('"a\nb"');
    expect(csvCell("a;b")).toBe('"a;b"');
  });
  it("writes empty cells for null/undefined and ISO for dates", () => {
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
    expect(csvCell(new Date("2026-12-08T15:00:00Z"))).toBe("2026-12-08T15:00:00.000Z");
  });
});

describe("toCsv", () => {
  it("starts with a UTF-8 BOM and uses CRLF line endings", () => {
    const out = toCsv(["a", "b"], [[1, "x"], [2, "=HYPERLINK()"]]);
    expect(out.charCodeAt(0)).toBe(0xfeff);
    expect(out.slice(1)).toBe("a,b\r\n1,x\r\n2,'=HYPERLINK()\r\n");
  });
});
