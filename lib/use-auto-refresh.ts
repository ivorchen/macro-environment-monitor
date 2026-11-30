"use client";

import { useEffect, useRef } from "react";

export const SIX_HOURS_MS = 6 * 60 * 60 * 1_000;
const MIN_DELAY_MS = 5_000;
const MAX_TIMEOUT_MS = 24 * 60 * 60 * 1_000;
const DEFAULT_FALLBACK_INTERVAL_MS = 15 * 60 * 1_000;
const DEFAULT_BUFFER_MS = 2_000;
const MIN_RETRY_GAP_MS = 60_000;

export function cacheExpiresAt(
  generatedAt: string | null | undefined,
  ttlMs = SIX_HOURS_MS,
): string | null {
  if (!generatedAt) return null;
  const parsed = Date.parse(generatedAt);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed + ttlMs).toISOString();
}

export function computeNextRefreshDelayMs(
  expiresAt: string | null | undefined,
  nowMs: number,
  bufferMs = DEFAULT_BUFFER_MS,
): number | null {
  if (!expiresAt) return null;
  const parsed = Date.parse(expiresAt);
  if (Number.isNaN(parsed)) return null;
  const raw = parsed + bufferMs - nowMs;
  return Math.min(Math.max(MIN_DELAY_MS, raw), MAX_TIMEOUT_MS);
}

export function useAutoRefresh(
  onRefresh: () => void,
  options: {
    expiresAt?: string | null;
    fallbackIntervalMs?: number;
    bufferMs?: number;
  } = {},
) {
  const {
    expiresAt = null,
    fallbackIntervalMs = DEFAULT_FALLBACK_INTERVAL_MS,
    bufferMs = DEFAULT_BUFFER_MS,
  } = options;

  const callbackRef = useRef(onRefresh);
  const lastTriggeredRef = useRef(0);

  useEffect(() => {
    callbackRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const triggerIfAllowed = () => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - lastTriggeredRef.current < MIN_RETRY_GAP_MS) return;
      lastTriggeredRef.current = now;
      callbackRef.current();
    };

    const delayMs = computeNextRefreshDelayMs(expiresAt, Date.now(), bufferMs);
    if (delayMs === null || !expiresAt) {
      const intervalId = window.setInterval(triggerIfAllowed, fallbackIntervalMs);
      const handleVisibility = () => {
        if (document.visibilityState === "visible") triggerIfAllowed();
      };
      document.addEventListener("visibilitychange", handleVisibility);
      return () => {
        window.clearInterval(intervalId);
        document.removeEventListener("visibilitychange", handleVisibility);
      };
    }

    const expiryMs = Date.parse(expiresAt);
    const timeoutId = window.setTimeout(triggerIfAllowed, delayMs);
    const handleVisibility = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() >= expiryMs + bufferMs) {
        triggerIfAllowed();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.clearTimeout(timeoutId);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [bufferMs, expiresAt, fallbackIntervalMs]);
}
