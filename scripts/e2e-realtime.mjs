// Dev helper: kitchen screen receives a guest QR order live, then bumps it. Usage: node scripts/e2e-realtime.mjs <tableToken> [code]
import { chromium } from "@playwright/test";
const [token, code, base = "http://localhost:3000"] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const staff = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
await staff.goto(base + "/login"); await staff.getByRole("button", { name: /Cocina/ }).click(); await staff.waitForURL(/kitchen/);
await staff.getByText("En vivo").waitFor();
const before = await staff.locator("li", { hasText: /^Mesa/ }).count();
const guest = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await guest.goto(`${base}/es/mesa/${token}`, { waitUntil: "networkidle" });
if (code) await guest.getByLabel(/Código de mesa/).fill(code);
const startBtn = guest.getByRole("button", { name: "Comenzar" });
if (await startBtn.isVisible().catch(() => false)) await startBtn.click();
await guest.getByRole("tab", { name: /Mis pedidos/ }).waitFor();
await guest.getByRole("tab", { name: /Mis pedidos/ }).click();
const known = new Set((await guest.getByText(/Pedido P-\d+/).allTextContents()).map((x) => x.match(/P-\d+/)[0]));
await guest.getByRole("tab", { name: /Menú/ }).click();
await guest.getByRole("button", { name: /Iced latte/ }).first().click();
await guest.getByRole("button", { name: /Agregar/ }).click();
await guest.getByRole("button", { name: /Ver pedido/ }).click();
const t0 = Date.now();
await guest.getByRole("button", { name: "Enviar pedido" }).click();
let orderCode;
for (let i = 0; i < 50 && !orderCode; i++) {
  orderCode = (await guest.getByText(/Pedido P-\d+/).allTextContents()).map((x) => x.match(/P-\d+/)[0]).find((c) => !known.has(c));
  if (!orderCode) await guest.waitForTimeout(200);
}
if (!orderCode) throw new Error("order not placed");
await staff.getByText(orderCode).waitFor({ timeout: 10000 });
console.log(`kitchen saw ${orderCode} live in ${Date.now() - t0} ms`);
const ticket = staff.locator("li", { hasText: orderCode });
await ticket.getByRole("button", { name: "Todo listo" }).click();
await staff.locator("section", { hasText: "Listos para entregar" }).getByText(orderCode).waitFor({ timeout: 10000 });
console.log("bumped to ready");
await guest.getByRole("tab", { name: /Mis pedidos/ }).click();
await guest.locator("li", { hasText: orderCode }).getByText("Listo", { exact: true }).first().waitFor({ timeout: 15000 });
console.log("guest sees Listo");
await browser.close();
