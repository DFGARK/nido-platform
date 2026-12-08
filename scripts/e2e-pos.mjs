// Dev helper: cashier opens cash, charges a table account in cash and makes a counter sale.
import { chromium } from "@playwright/test";
const base = process.argv[2] || "http://localhost:3000";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(base + "/login"); await page.getByRole("button", { name: /^Caja/ }).click(); await page.waitForURL(/pos/);
await page.getByRole("button", { name: "Caja", exact: true }).click();
if (await page.getByRole("button", { name: "Abrir caja" }).isVisible().catch(() => false)) {
  await page.getByLabel(/Fondo inicial/).fill("500");
  await page.getByRole("button", { name: "Abrir caja" }).click();
  await page.getByText("Caja abierta ·").waitFor();
}
console.log("cash open");
await page.getByRole("button", { name: "Cuentas" }).click();
for (const label of ["M1", "M2", "M4", "M7"]) {
  await page.getByRole("button", { name: new RegExp(`Mesa ${label}`) }).click();
  if (!(await page.getByRole("button", { name: /^Cobrar Q/ }).isVisible().catch(() => false))) continue;
  await page.getByRole("button", { name: /^Cobrar Q/ }).click();
  await page.getByText("Comprobante interno").waitFor();
  await page.screenshot({ path: "/tmp/shots/pos-receipt.png" });
  await page.getByRole("button", { name: "Cerrar", exact: true }).click();
  console.log("table paid", label);
  break;
}
await page.getByRole("button", { name: "Mostrador" }).click();
await page.getByRole("button", { name: /Espresso/ }).first().click();
await page.getByRole("button", { name: /Agregar/ }).click();
await page.getByRole("button", { name: /Cobrar y enviar/ }).click();
await page.waitForTimeout(1500);
console.log("status:", await page.locator("p[role=status]").first().textContent().catch(() => "none"));
await page.getByText(/Venta P-\d+ registrada/).waitFor();
console.log((await page.getByText(/Venta P-\d+ registrada/).textContent()));
await page.getByRole("button", { name: "Cerrar", exact: true }).click();
await page.getByRole("button", { name: "Caja", exact: true }).click();
await page.screenshot({ path: "/tmp/shots/pos-cash.png", fullPage: true });
console.log(errors.length ? "CONSOLE ERRORS:\n" + errors.join("\n") : "no console errors");
await browser.close();
