import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "./i18n/routing";

const intl = createMiddleware(routing);
const STAFF = /^\/(admin|kitchen|service|reception|pos|login)(\/|$)/;

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (STAFF.test(pathname)) {
    // Staff areas: refresh Supabase auth cookies when Supabase is configured.
    const demoFlag = process.env.NEXT_PUBLIC_DEMO_MODE;
    const stage = process.env.NIDO_ENV ?? "local";
    const demo = demoFlag ? demoFlag === "true" || demoFlag === "1"
      : !process.env.DATABASE_URL && (stage === "local" || stage === "demo");
    if (process.env.NEXT_PUBLIC_SUPABASE_URL && !demo) {
      const { refreshSupabaseSession } = await import("./lib/supabase/proxy");
      return refreshSupabaseSession(request);
    }
    return NextResponse.next();
  }
  return intl(request);
}

export const config = {
  // Everything except API, Next internals and files with an extension.
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
