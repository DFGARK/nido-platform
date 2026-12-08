import { describe, expect, it } from "vitest";
import { addDays, localDay, localHHMM, localToIso, minutesSince } from "@/lib/dates";

describe("business time zone (America/Guatemala, UTC-6)", () => {
  it("converts local wall time to UTC", () => {
    expect(localToIso("2026-12-08", "09:00")).toBe("2026-12-08T15:00:00.000Z");
    expect(localToIso("2026-12-08", "19:30")).toBe("2026-12-09T01:30:00.000Z");
  });
  it("computes the local calendar day, not the UTC one", () => {
    // 02:00 UTC on the 9th is still the evening of the 8th in Guatemala
    expect(localDay(new Date("2026-12-09T02:00:00Z"))).toBe("2026-12-08");
    expect(localDay(new Date("2026-12-09T06:00:00Z"))).toBe("2026-12-09");
  });
  it("adds days across month and year boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });
  it("formats local HH:MM in 24h", () => {
    expect(localHHMM("2026-12-09T01:30:00Z")).toBe("19:30");
  });
  it("never returns negative elapsed minutes", () => {
    const now = Date.parse("2026-12-08T15:00:00Z");
    expect(minutesSince("2026-12-08T14:30:00Z", now)).toBe(30);
    expect(minutesSince("2026-12-08T16:00:00Z", now)).toBe(0);
  });
});
