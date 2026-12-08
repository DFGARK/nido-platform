import { describe, expect, it } from "vitest";
import { formatQ, parseQ } from "@/lib/currency";

describe("formatQ", () => {
  it("formats integer cents as quetzales", () => {
    expect(formatQ(2500)).toBe("Q25.00");
    expect(formatQ(5)).toBe("Q0.05");
    expect(formatQ(123456789)).toBe("Q1,234,567.89");
  });
  it("keeps the sign on negative amounts (refunds)", () => {
    expect(formatQ(-1550)).toBe("-Q15.50");
  });
  it("accepts bigint and shows a dash for missing values", () => {
    expect(formatQ(BigInt(1000))).toBe("Q10.00");
    expect(formatQ(null)).toBe("—");
    expect(formatQ(undefined)).toBe("—");
  });
});

describe("parseQ", () => {
  it("parses common inputs into cents", () => {
    expect(parseQ("25")).toBe(2500);
    expect(parseQ("25.5")).toBe(2550);
    expect(parseQ("Q25.50")).toBe(2550);
    expect(parseQ("q 1,250.05")).toBe(125005);
    expect(parseQ("0")).toBe(0);
  });
  it("rejects invalid or ambiguous amounts", () => {
    for (const bad of ["", "abc", "-5", "1.234", "1e3", "12.", ".5"]) expect(parseQ(bad)).toBeNull();
  });
  it("round-trips with formatQ", () => {
    for (const c of [0, 1, 99, 100, 2550, 999999]) expect(parseQ(formatQ(c))).toBe(c);
  });
});
