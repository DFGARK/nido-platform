// Dev helper: staff & roles, audit log viewer, notifications, and permission denial for a non-owner.
import { chromium } from "@playwright/test";
const base = "http://localhost:3000";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const login = async (role) => { const c = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await c.newPage();
  await p.goto(base + "/login", { waitUntil: "networkidle" }); await p.getByRole("button", { name: new RegExp(role) }).first().click(); await p.waitForURL((u) => !u.pathname.startsWith("/login")); return p; };
const errors = [];
const page = await login("Propietario");
page.on("pageerror", (e) => errors.push(String(e)));
const status = async () => (await page.getByRole("status").first().innerText()).trim();
await page.goto(base + "/admin/staff", { waitUntil: "networkidle" });
const row = page.locator("tr", { hasText: /Mesero/ }).first();
await row.getByRole("button", { name: "Editar" }).click();
await page.getByLabel("Exigir verificación en dos pasos").check();
await page.getByRole("button", { name: "Guardar", exact: true }).click(); await page.waitForTimeout(1500); console.log("member:", await status());
await page.getByRole("button", { name: "Invitar persona" }).click();
console.log("invite disabled in demo:", await page.getByRole("button", { name: "Enviar invitación" }).isDisabled());
await page.screenshot({ path: "/tmp/shots/staff.png", fullPage: true });
await page.goto(base + "/admin/audit", { waitUntil: "networkidle" });
console.log("audit rows:", await page.locator("tbody tr").count(), "|", (await page.locator("tbody tr").first().innerText()).replace(/\s+/g, " ").slice(0, 120));
await page.screenshot({ path: "/tmp/shots/audit.png", fullPage: true });
await page.goto(base + "/admin/notifications", { waitUntil: "networkidle" });
console.log("notifications:", await page.locator("li").count());
const mark = page.getByRole("button", { name: "Marcar todo como leído" });
if (await mark.count()) { await mark.click(); await page.waitForTimeout(1500); console.log("after mark:", await page.locator("h1 + p").innerText()); }
const cashier = await login("^Caja");
for (const p of ["/admin/staff", "/admin/settings", "/admin/audit", "/admin/menu"]) { await cashier.goto(base + p, { waitUntil: "networkidle" }); console.log("cashier", p, "->", new URL(cashier.url()).pathname); }
console.log(errors.length ? errors.join("\n") : "no errors"); await b.close();
