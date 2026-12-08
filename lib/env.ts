import "server-only";

/**
 * Centralized, validated environment access (server only).
 * Demo mode is refused in production deployments so that demo admin access
 * can never be enabled there.
 */
const truthy = (v: string | undefined) => v === "1" || v === "true";
const stage = (process.env.NIDO_ENV ?? "local") as "local" | "demo" | "staging" | "production";

/**
 * Demo mode: explicit NEXT_PUBLIC_DEMO_MODE wins. When it is not set, a local/demo checkout without
 * DATABASE_URL runs the demo so that `pnpm install && pnpm dev` works with no configuration.
 * Staging and production never fall back to demo.
 */
function resolveDemoMode(): boolean {
  const v = process.env.NEXT_PUBLIC_DEMO_MODE;
  if (v !== undefined && v !== "") return truthy(v);
  return !process.env.DATABASE_URL && (stage === "local" || stage === "demo");
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  /** deployment stage: local | demo | staging | production */
  stage,
  demoMode: resolveDemoMode(),
  databaseUrl: process.env.DATABASE_URL || undefined,
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL || undefined,
  supabasePublishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || undefined,
  /** server-only secret key, used solely to send staff invitations (never NEXT_PUBLIC). */
  supabaseSecretKey: process.env.SUPABASE_SECRET_KEY || undefined,
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
  businessSlug: process.env.NIDO_BUSINESS_SLUG || "nido",
  sessionSecret: process.env.NIDO_SESSION_SECRET || undefined,
  cronSecret: process.env.CRON_SECRET || undefined,
  pgliteDir: process.env.NIDO_PGLITE_DIR || ".data/pglite",
};

if (env.demoMode && env.stage === "production") {
  throw new Error("NEXT_PUBLIC_DEMO_MODE cannot be enabled when NIDO_ENV=production.");
}

/** Which data backend is active. */
export function dataBackend(): "pglite" | "postgres" {
  return env.databaseUrl ? "postgres" : "pglite";
}

/** Supabase Auth is used whenever it is configured and we are not in demo mode. */
export function authBackend(): "demo" | "supabase" {
  if (env.demoMode) return "demo";
  if (env.supabaseUrl && env.supabasePublishableKey) return "supabase";
  // Without Supabase and without demo mode nobody can sign in (safe default).
  return "supabase";
}
