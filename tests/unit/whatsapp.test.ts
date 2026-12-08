import { describe, expect, it } from "vitest";
import { normalizeWhatsApp, whatsappLink } from "@/lib/integrations/whatsapp";

describe("whatsapp links", () => {
  it("normalizes numbers to digits only", () => {
    expect(normalizeWhatsApp("+502 5555-0000")).toBe("50255550000");
    expect(normalizeWhatsApp("123")).toBeNull();
    expect(normalizeWhatsApp(null)).toBeNull();
  });
  it("builds an official wa.me link with an encoded message", () => {
    expect(whatsappLink("+502 5555 0000", "Hola, reservé NIDO-001 & más")).toBe(
      "https://wa.me/50255550000?text=Hola%2C%20reserv%C3%A9%20NIDO-001%20%26%20m%C3%A1s",
    );
    expect(whatsappLink("50255550000", null)).toBe("https://wa.me/50255550000");
  });
  it("returns null when no valid number is configured (never invents one)", () => {
    expect(whatsappLink("", "Hola")).toBeNull();
    expect(whatsappLink(undefined, "Hola")).toBeNull();
  });
});
