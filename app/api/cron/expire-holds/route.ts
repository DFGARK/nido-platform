import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { env } from "@/lib/env";
import { rpc } from "@/lib/db";

/**
 * Marks reservation holds that passed their hold time as "expired".
 * Capacity already ignores expired holds; this keeps statuses tidy for staff.
 * Call from a scheduler with: Authorization: Bearer $CRON_SECRET
 */
export async function GET(req: Request) {
  const secret = env.cronSecret;
  const given = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const ok = !!secret && secret.length >= 16 && given.length === secret.length &&
    crypto.timingSafeEqual(Buffer.from(given), Buffer.from(secret));
  if (!ok) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const expired = await rpc<number>({ role: "service" }, "public.expire_reservation_holds");
  return NextResponse.json({ expired });
}
