// Dev helper: guest QR ordering flow. Usage: node scripts/e2e-table.mjs <tableToken> <code> [base]
import { chromium } from "@playwright/test";
const [token, code, base = "http://localhost:3000"] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(`${base}/mesa/${token}`, { waitUntil: "networkidle" });
console.log("redirected to", page.url());
await page.goto(`${base}/es/mesa/${token}`, { waitUntil: "networkidle" });
await page.screenshot({ path: "/tmp/shots/t0.png" });
if (code) {
  await page.getByLabel(/Código de mesa/).fill("0000");
  await page.getByRole("button", { name: "Comenzar" }).click();
  await page.getByText("El código no es correcto.").waitFor();
  console.log("wrong code rejected");
  await page.getByLabel(/Código de mesa/).fill(code);
}
await page.getByRole("button", { name: "Comenzar" }).click();
await page.getByRole("tab", { name: /Mis pedidos/ }).waitFor({ timeout: 15000 });
await page.screenshot({ path: "/tmp/shots/t1.png" });
// add the first orderable product from the list
const rows = page.locator("[data-menu-section] li button");
const n = await rows.count();
for (let i = 0; i < n; i++) {
  await rows.nth(i).click();
  const add = page.getByRole("button", { name: /Agregar/ });
  if (await add.isVisible().catch(() => false) && await add.isEnabled()) { await add.click(); break; }
  await page.keyboard.press("Escape");
}
await page.getByRole("button", { name: /Ver pedido/ }).click();
await page.screenshot({ path: "/tmp/shots/t2.png" });
await page.getByRole("button", { name: "Enviar pedido" }).click();
await page.getByText(/Pedido P-\d+/).first().waitFor({ timeout: 15000 });
await page.getByRole("button", { name: "Llamar al mesero" }).click();
await page.waitForTimeout(800);
await page.screenshot({ path: "/tmp/shots/t3.png" });
// reload: session persists through the httpOnly cookie
await page.reload({ waitUntil: "networkidle" });
console.log("after reload joined:", await page.getByRole("tab", { name: /Mis pedidos/ }).isVisible());
const cookies = await ctx.cookies();
console.log("guest cookie httpOnly:", cookies.filter((c) => c.name.startsWith("nido_g_")).map((c) => c.httpOnly));
console.log(errors.length ? "CONSOLE ERRORS:\n" + errors.join("\n") : "no console errors");
await browser.close();
