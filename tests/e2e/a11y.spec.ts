import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// WCAG 2.0/2.1/2.2 A and AA rules checked automatically by axe. Manual review is still required.
const tags = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const pages = ["/es", "/en", "/es/menu", "/es/playroom", "/es/reservations", "/es/birthdays", "/es/events", "/es/contact", "/login"];

for (const path of pages) {
  test(`no automatic WCAG AA violations on ${path} @mobile`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const { violations } = await new AxeBuilder({ page }).withTags(tags).analyze();
    const summary = violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
    expect(summary).toEqual([]);
  });
}

const staffPages: [RegExp, string][] = [
  [/^Propietario/, "/admin"], [/^Propietario/, "/admin/reservations"], [/^Propietario/, "/admin/menu"],
  [/^Propietario/, "/admin/settings"], [/^Cocina/, "/kitchen"], [/^Mesero/, "/service"],
  [/^Caja/, "/pos"], [/^Recepci/, "/reception"],
];
for (const [role, path] of staffPages) {
  test(`no automatic WCAG AA violations on staff page ${path}`, async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: role }).first().click();
    await page.waitForURL((u) => !u.pathname.startsWith("/login"));
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const { violations } = await new AxeBuilder({ page }).withTags(tags).analyze();
    const summary = violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
    expect(summary).toEqual([]);
  });
}
