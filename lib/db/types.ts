export type Row = Record<string, unknown>;

export interface Queryable {
  query<T = Row>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
}

export interface Driver {
  /** Run fn inside a transaction on a dedicated connection. */
  transaction<T>(fn: (tx: Queryable) => Promise<T>): Promise<T>;
  /** Superuser/maintenance query outside of any role context (migrations, seed, jobs). */
  exec(sql: string): Promise<void>;
  /** Subscribe to NOTIFY channel; returns an unsubscribe function. */
  listen(channel: string, cb: (payload: string) => void): Promise<() => Promise<void>>;
  /** Closes connections (tests and scripts). */
  close(): Promise<void>;
}

export type DbContext =
  | { role: "anon" }
  | { role: "authenticated"; userId: string; email?: string | null }
  | { role: "service" };
