// Dev helper: demo staff login + screenshot of a staff page. Usage: node scripts/e2e-staff.mjs <roleLabel> <path> <out.png> [width]
import { chromium } from "@playwright/test";
const [role, path, out, width = "1440", base = "http://localhost:3000"] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: Number(width), height: 900 } });
const errors = [];
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(base + "/login", { waitUntil: "networkidle" });
await page.getByRole("button", { name: new RegExp(role) }).first().click();
await page.waitForURL((u) => !u.pathname.startsWith("/login"));
await page.waitForLoadState("networkidle");
if (path) await page.goto(base + path, { waitUntil: "networkidle" });
await page.waitForTimeout(800);
console.log("at", page.url());
await page.screenshot({ path: out, fullPage: true });
console.log(errors.length ? "CONSOLE ERRORS:\n" + errors.join("\n") : "no console errors");
await browser.close();
