import { describe, expect, it, vi } from "vitest";
import { AppError, toAppError } from "@/lib/db/errors";
import { staffError } from "@/components/staff/errors";

describe("toAppError", () => {
  it("maps PostgreSQL codes to stable app codes", () => {
    expect(toAppError({ code: "42501", message: "x" })).toMatchObject({ code: "forbidden", status: 403 });
    expect(toAppError({ code: "23505", message: "x" })).toMatchObject({ code: "duplicate", status: 409 });
    expect(toAppError({ code: "23503", message: "x" })).toMatchObject({ code: "in_use", status: 409 });
    expect(toAppError({ code: "P0001", message: "capacity_exceeded" })).toMatchObject({ code: "capacity_exceeded", status: 409 });
    expect(toAppError({ code: "22023", message: "invalid_phone" })).toMatchObject({ code: "invalid_phone", status: 400 });
    expect(toAppError({ code: "23514", message: "chk" })).toMatchObject({ code: "invalid_input" });
  });
  it("hides unexpected errors behind a generic code", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const e = toAppError(new Error("connection string with secrets"));
    expect(e.code).toBe("unexpected_error");
    expect(e.message).not.toContain("secrets");
    spy.mockRestore();
  });
  it("passes AppError through", () => {
    const e = new AppError("not_found", undefined, 404);
    expect(toAppError(e)).toBe(e);
  });
});

describe("staffError", () => {
  it("translates known codes and falls back for unknown ones", () => {
    expect(staffError("forbidden")).toMatch(/permiso/);
    expect(staffError("something_new")).toBe(staffError("unexpected_error"));
    expect(staffError(undefined)).toBe(staffError("unexpected_error"));
  });
});
