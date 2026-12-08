import "server-only";
import type { Driver, Queryable } from "./types";

/** PGlite (embedded PostgreSQL, WASM) — local demo backend, persisted on disk. */
export async function createPgliteDriver(dataDir: string): Promise<Driver> {
  const { PGlite } = await import("@electric-sql/pglite");
  const fs = await import("node:fs");
  fs.mkdirSync(dataDir, { recursive: true });
  const db = await PGlite.create(dataDir);
  return {
    async transaction(fn) {
      return db.transaction(async (tx) => fn(tx as unknown as Queryable));
    },
    async exec(sql) {
      await db.exec(sql);
    },
    async listen(channel, cb) {
      const unsub = await db.listen(channel, cb);
      return async () => unsub();
    },
    async close() {
      await db.close();
    },
  };
}

/** node-postgres — local Postgres or Supabase (DATABASE_URL). */
export async function createPgDriver(connectionString: string): Promise<Driver> {
  const pg = await import("pg");
  const Pool = pg.default?.Pool ?? (pg as unknown as { Pool: typeof import("pg").Pool }).Pool;
  const types = pg.default?.types ?? (pg as unknown as { types: typeof import("pg").types }).types;
  // Money is stored as bigint cents; parse int8 as number like PGlite does (amounts stay far below 2^53).
  types.setTypeParser(20, (v: string) => { const n = Number(v); return Number.isSafeInteger(n) ? n : v; });
  const pool = new Pool({
    connectionString,
    max: Number(process.env.DATABASE_POOL_MAX ?? 5),
    ssl: /sslmode=require|supabase\.co|pooler\.supabase/.test(connectionString) ? { rejectUnauthorized: false } : undefined,
  });
  // An idle connection dropped by the server (restart, failover) must not crash the process.
  pool.on("error", (e) => console.error("[db] idle connection error", (e as { code?: string }).code ?? e.message));
  return {
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query("begin");
        const res = await fn(client as unknown as Queryable);
        await client.query("commit");
        return res;
      } catch (e) {
        await client.query("rollback").catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    },
    async exec(sql) {
      await pool.query(sql);
    },
    async listen(channel, cb) {
      const client = await pool.connect();
      const handler = (msg: { channel: string; payload?: string }) => {
        if (msg.channel === channel) cb(msg.payload ?? "");
      };
      client.on("notification", handler);
      await client.query(`listen ${channel.replace(/[^a-z_]/g, "")}`);
      return async () => {
        client.off("notification", handler);
        await client.query(`unlisten ${channel.replace(/[^a-z_]/g, "")}`).catch(() => {});
        client.release();
      };
    },
    async close() {
      await pool.end();
    },
  };
}
