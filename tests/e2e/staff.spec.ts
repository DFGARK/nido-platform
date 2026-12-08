import { expect, test, type Page } from "@playwright/test";

async function loginAs(page: Page, role: RegExp) {
  await page.goto("/login");
  await page.getByRole("button", { name: role }).first().click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

test.describe("staff areas", () => {
  test("admin requires a session", async ({ page }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/login/);
  });

  test("owner reaches the dashboard and reports", async ({ page }) => {
    await loginAs(page, /^Propietario/);
    await page.goto("/admin/reports");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText(/Q\d/).first()).toBeVisible();
  });

  test("kitchen cannot open admin settings", async ({ page }) => {
    await loginAs(page, /^Cocina/);
    await page.goto("/admin/settings");
    await expect(page).not.toHaveURL(/\/admin\/settings$/);
  });

  test("kitchen board loads", async ({ page }) => {
    await loginAs(page, /^Cocina/);
    await page.goto("/kitchen");
    await expect(page.getByRole("heading").first()).toBeVisible();
  });
});
