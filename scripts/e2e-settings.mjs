// Dev helper: settings tabs (contact, hours, capacity, flags) and audit trail.
import { chromium } from "@playwright/test";
const base = "http://localhost:3000";
const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
const errors = []; page.on("pageerror", (e) => errors.push(String(e))); page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
const status = async () => (await page.getByRole("status").first().innerText()).trim();
await page.goto(base + "/login", { waitUntil: "networkidle" });
await page.getByRole("button", { name: /Propietario/ }).first().click();
await page.waitForURL((u) => !u.pathname.startsWith("/login"));
await page.goto(base + "/admin/settings", { waitUntil: "networkidle" });
await page.getByLabel("Correo").fill("no-es-correo");
await page.locator("form", { has: page.getByLabel("Correo") }).getByRole("button", { name: "Guardar" }).click(); await page.waitForTimeout(1000); console.log("bad email:", await status());
await page.getByLabel("Correo").fill("");
await page.screenshot({ path: "/tmp/shots/settings.png", fullPage: true });
for (const t of ["playroom", "hours", "booking", "operation", "flags"]) {
  await page.goto(base + "/admin/settings?tab=" + t, { waitUntil: "networkidle" });
  await page.screenshot({ path: `/tmp/shots/settings-${t}.png`, fullPage: true });
}
await page.goto(base + "/admin/settings?tab=hours", { waitUntil: "networkidle" });
await page.getByRole("button", { name: "Guardar horario" }).click(); await page.waitForTimeout(1200); console.log("hours:", await status());
await page.goto(base + "/admin/settings?tab=booking", { waitUntil: "networkidle" });
await page.getByLabel("Límite de seguridad").first().fill("1");
await page.getByRole("button", { name: "Guardar", exact: true }).first().click(); await page.waitForTimeout(1200); console.log("hard<total:", await status());
await page.goto(base + "/admin/settings?tab=flags", { waitUntil: "networkidle" });
const sw = page.getByRole("switch", { name: "Talleres y actividades públicas" });
await sw.click(); await page.waitForTimeout(1200); console.log("flag:", await status());
await sw.click(); await page.waitForTimeout(1200);
console.log(errors.length ? errors.join("\n") : "no errors"); await b.close();
