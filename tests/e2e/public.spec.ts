import { expect, test } from "@playwright/test";

test.describe("public site", () => {
  test("home loads in Spanish and English with the demo notice @mobile", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto("/es");
    await expect(page).toHaveTitle(/Nido/i);
    await expect(page.getByText(/demostraci[oó]n|demo/i).first()).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "es");
    await page.goto("/en");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    expect(errors).toEqual([]);
  });

  test("menu lists products with prices in quetzales", async ({ page }) => {
    await page.goto("/es/menu");
    await expect(page.getByText(/Q\d+\.\d{2}/).first()).toBeVisible();
  });

  test("reservations page shows availability", async ({ page }) => {
    await page.goto("/es/reservations");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("unknown pages return the not-found page", async ({ page }) => {
    const res = await page.goto("/es/esto-no-existe");
    expect(res?.status()).toBe(404);
  });

  test("an invalid table QR does not open ordering", async ({ page }) => {
    await page.goto("/es/mesa/token-invalido-de-prueba-0000");
    await expect(page.getByText(/no (es v[aá]lid|encontr)|inv[aá]lid/i).first()).toBeVisible();
  });
});
