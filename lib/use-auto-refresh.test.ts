import { describe, expect, it } from "vitest";

import {
  cacheExpiresAt,
  computeNextRefreshDelayMs,
  SIX_HOURS_MS,
} from "./use-auto-refresh";

describe("cache auto-refresh helpers", () => {
  it("computes cache expiry 6 hours after generatedAt", () => {
    expect(cacheExpiresAt("2026-11-29T02:00:00.000Z")).toBe(
      "2026-11-29T08:00:00.000Z",
    );
    expect(cacheExpiresAt("2026-11-29T02:00:00.000Z", SIX_HOURS_MS)).toBe(
      "2026-11-29T08:00:00.000Z",
    );
  });

  it("returns null for missing or invalid timestamps", () => {
    expect(cacheExpiresAt(null)).toBeNull();
    expect(cacheExpiresAt(undefined)).toBeNull();
    expect(cacheExpiresAt("not-a-date")).toBeNull();
    expect(computeNextRefreshDelayMs(null, Date.now())).toBeNull();
    expect(computeNextRefreshDelayMs("invalid", Date.now())).toBeNull();
  });

  it("computes next refresh delay with buffer and clamps min/max bounds", () => {
    const expiry = "2026-11-29T08:00:00.000Z";
    const expiryMs = Date.parse(expiry);

    expect(computeNextRefreshDelayMs(expiry, expiryMs - 60_000, 2_000)).toBe(62_000);
    expect(computeNextRefreshDelayMs(expiry, expiryMs + 30_000, 2_000)).toBe(5_000);
    expect(computeNextRefreshDelayMs(expiry, expiryMs - 48 * 60 * 60 * 1_000, 2_000)).toBe(
      24 * 60 * 60 * 1_000,
    );
  });
});
