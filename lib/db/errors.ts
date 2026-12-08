/** Application error carrying a stable code that the UI translates. */
export class AppError extends Error {
  constructor(
    public code: string,
    public detail?: string,
    public status = 400,
  ) {
    super(code);
  }
}

type PgLikeError = { code?: string; message?: string; detail?: string };

/** Maps PostgreSQL errors raised by our functions to AppError codes. */
export function toAppError(e: unknown): AppError {
  if (e instanceof AppError) return e;
  const pe = e as PgLikeError;
  const msg = pe?.message ?? "";
  if (pe?.code === "42501") return new AppError("forbidden", pe.detail, 403);
  if (pe?.code === "P0002") return new AppError(msg || "not_found", pe.detail, 404);
  if (pe?.code === "P0001" || pe?.code === "22023") return new AppError(msg, pe.detail, pe.code === "P0001" ? 409 : 400);
  if (pe?.code === "23505") return new AppError("duplicate", pe.detail, 409);
  if (pe?.code === "23503") return new AppError("in_use", pe.detail, 409);
  if (pe?.code === "23514" || pe?.code === "23502" || pe?.code === "22P02") return new AppError("invalid_input", undefined, 400);
  console.error("[db] unexpected error", e);
  return new AppError("unexpected_error", undefined, 500);
}
