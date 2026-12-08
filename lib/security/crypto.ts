import "server-only";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { env } from "@/lib/env";

let cached: string | undefined;

/** Secret for signing local (demo) session cookies. */
export function sessionSecret(): string {
  if (cached) return cached;
  if (env.sessionSecret && env.sessionSecret.length >= 32) return (cached = env.sessionSecret);
  if (env.stage === "production" || env.stage === "staging") {
    throw new Error("NIDO_SESSION_SECRET (>= 32 chars) is required outside local/demo.");
  }
  const file = path.resolve(process.cwd(), ".data", "session-secret");
  try {
    cached = fs.readFileSync(file, "utf8").trim();
  } catch {
    cached = crypto.randomBytes(32).toString("hex");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, cached, { mode: 0o600 });
  }
  return cached;
}

export function sign(value: string): string {
  const mac = crypto.createHmac("sha256", sessionSecret()).update(value).digest("base64url");
  return `${value}.${mac}`;
}

export function unsign(signed: string | undefined | null): string | null {
  if (!signed) return null;
  const i = signed.lastIndexOf(".");
  if (i <= 0) return null;
  const value = signed.slice(0, i);
  const expected = Buffer.from(sign(value));
  const given = Buffer.from(signed);
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return null;
  return value;
}

export function randomKey(bytes = 24) {
  return crypto.randomBytes(bytes).toString("base64url");
}
