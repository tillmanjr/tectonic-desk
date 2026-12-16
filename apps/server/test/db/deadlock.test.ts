import { describe, expect, it, vi } from "vitest";
import { isDeadlock, retryOnDeadlock } from "../../src/db/deadlock.js";

const deadlock = (where: "top" | "cause") =>
  where === "top"
    ? Object.assign(new Error("deadlock detected"), { code: "40P01" })
    : new Error("query failed", { cause: { code: "40P01" } });

describe("deadlock retry (revision history review)", () => {
  it("recognises Postgres' deadlock code, directly or as drizzle's cause", () => {
    expect(isDeadlock(deadlock("top"))).toBe(true);
    expect(isDeadlock(deadlock("cause"))).toBe(true);
    expect(isDeadlock(new Error("other", { cause: { code: "23505" } }))).toBe(false);
    expect(isDeadlock(new Error("plain"))).toBe(false);
    expect(isDeadlock("text")).toBe(false);
    expect(isDeadlock(null)).toBe(false);
  });

  it("retries once after a deadlock and gives up on the second or on anything else", async () => {
    const once = vi.fn().mockRejectedValueOnce(deadlock("cause")).mockResolvedValueOnce(7);
    expect(await retryOnDeadlock(once)).toBe(7);
    expect(once).toHaveBeenCalledTimes(2);

    const twice = vi.fn().mockRejectedValue(deadlock("top"));
    await expect(retryOnDeadlock(twice)).rejects.toThrow("deadlock detected");
    expect(twice).toHaveBeenCalledTimes(2);

    const other = vi.fn().mockRejectedValue(new Error("boom"));
    await expect(retryOnDeadlock(other)).rejects.toThrow("boom");
    expect(other).toHaveBeenCalledTimes(1);
  });
});
