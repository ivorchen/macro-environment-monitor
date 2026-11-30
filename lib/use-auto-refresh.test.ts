// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import {
  cacheExpiresAt,
  computeNextRefreshDelayMs,
  SIX_HOURS_MS,
  useAutoRefresh,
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

it("retries unchanged expiry on a visible tab and reschedules when fresh data arrives", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-29T08:00:00Z"));
  const refresh = vi.fn();
  const retryMs = 60_000;
  const { rerender, unmount } = renderHook(
    ({ expiresAt }) => useAutoRefresh(refresh, { expiresAt, fallbackIntervalMs: retryMs, bufferMs: 0 }),
    { initialProps: { expiresAt: new Date(Date.now() + retryMs).toISOString() } },
  );
  try {
    act(() => vi.advanceTimersByTime(retryMs));
    expect(refresh).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(retryMs));
    expect(refresh).toHaveBeenCalledTimes(2);
    rerender({ expiresAt: new Date(Date.now() + SIX_HOURS_MS).toISOString() });
    act(() => vi.advanceTimersByTime(retryMs));
    expect(refresh).toHaveBeenCalledTimes(2);
    act(() => vi.advanceTimersByTime(SIX_HOURS_MS - retryMs));
    expect(refresh).toHaveBeenCalledTimes(3);
  } finally {
    unmount();
    vi.useRealTimers();
  }
});

it("stops rescheduling when onRefresh unmounts the component synchronously", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-11-29T08:00:00Z"));
  const retryMs = 60_000;
  let unmountHook: () => void = () => {};
  const refresh = vi.fn(() => unmountHook());
  const { unmount } = renderHook(() =>
    useAutoRefresh(refresh, {
      expiresAt: new Date(Date.now() + retryMs).toISOString(),
      fallbackIntervalMs: retryMs,
      bufferMs: 0,
    }),
  );
  unmountHook = unmount;
  try {
    act(() => vi.advanceTimersByTime(retryMs));
    expect(refresh).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(retryMs * 5));
    expect(refresh).toHaveBeenCalledTimes(1);
  } finally {
    unmount();
    vi.useRealTimers();
  }
});
