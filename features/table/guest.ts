import "server-only";
import { createHash } from "node:crypto";
import { cookies, headers } from "next/headers";
import { env } from "@/lib/env";

/** Guest tokens live in an httpOnly cookie per table (never exposed to client JS). */
export function guestCookieName(tableToken: string) {
  return "nido_g_" + createHash("sha256").update(tableToken).digest("hex").slice(0, 12);
}

export async function readGuestToken(tableToken: string): Promise<string | null> {
  return (await cookies()).get(guestCookieName(tableToken))?.value ?? null;
}

export async function writeGuestToken(tableToken: string, guestToken: string) {
  (await cookies()).set(guestCookieName(tableToken), guestToken, {
    httpOnly: true, sameSite: "lax", secure: env.stage === "production", path: "/", maxAge: 60 * 60 * 12,
  });
}

export async function clearGuestToken(tableToken: string) {
  (await cookies()).delete(guestCookieName(tableToken));
}

/** Coarse, non-identifying client fingerprint used only for join rate limiting. */
export async function clientFingerprint() {
  const h = await headers();
  const raw = (h.get("x-forwarded-for")?.split(",")[0] ?? "") + "|" + (h.get("user-agent") ?? "");
  return createHash("sha256").update(raw).digest("hex").slice(0, 24);
}
