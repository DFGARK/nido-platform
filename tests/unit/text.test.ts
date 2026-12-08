import { describe, expect, it } from "vitest";
import { i18n, slugify } from "@/lib/text/slug";
import { missingEn, tx } from "@/lib/i18n/text";

describe("slugify", () => {
  it("strips accents, lowercases and hyphenates", () => {
    expect(slugify("Café con Leche")).toBe("cafe-con-leche");
    expect(slugify("  Niños & Papás!! ")).toBe("ninos-papas");
    expect(slugify("Ñandú")).toBe("nandu");
  });
  it("respects the max length without a trailing hyphen", () => {
    const s = slugify("a".repeat(10) + " " + "b".repeat(10), 11);
    expect(s).toBe("aaaaaaaaaa");
    expect(s.length).toBeLessThanOrEqual(11);
  });
  it("returns an empty string for symbols only", () => {
    expect(slugify("!!!")).toBe("");
  });
});

describe("i18n / tx", () => {
  it("drops an empty English text", () => {
    expect(i18n(" Hola ", "  ")).toEqual({ es: "Hola" });
    expect(i18n("Hola", "Hello")).toEqual({ es: "Hola", en: "Hello" });
  });
  it("falls back to Spanish when English is missing", () => {
    expect(tx({ es: "Hola" }, "en")).toBe("Hola");
    expect(tx({ es: "Hola", en: "Hello" }, "en")).toBe("Hello");
    expect(tx(null, "es")).toBe("");
  });
  it("flags missing translations for admins", () => {
    expect(missingEn({ es: "Hola" })).toBe(true);
    expect(missingEn({ es: "Hola", en: " " })).toBe(true);
    expect(missingEn({ es: "Hola", en: "Hello" })).toBe(false);
  });
});
