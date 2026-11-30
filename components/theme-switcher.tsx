"use client";

import type { MouseEvent } from "react";
import { useEffect, useState } from "react";

import { useI18n } from "@/lib/i18n";

export const THEME_STORAGE_KEY = "macro-monitor-theme-v1";
export type Theme = "light" | "dark";
export type ThemeMode = "light" | "dark" | "auto";

const THEME_CYCLE: readonly ThemeMode[] = ["light", "dark", "auto"];

function resolveTheme(mode: ThemeMode): Theme {
  if (mode === "light" || mode === "dark") return mode;
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyThemeMode(mode: ThemeMode) {
  const theme = resolveTheme(mode);
  document.documentElement.dataset.themeMode = mode;
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
}

function readInitialMode(): ThemeMode {
  const attr = document.documentElement.dataset.themeMode;
  if (attr === "light" || attr === "dark" || attr === "auto") return attr;
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "light" || saved === "dark" || saved === "auto") return saved;
  } catch {
    // Storage is optional.
  }
  return "auto";
}

export function ThemeSwitcher() {
  const { t } = useI18n();
  const [mode, setMode] = useState<ThemeMode>("auto");

  useEffect(() => {
    const timer = window.setTimeout(() => setMode(readInitialMode()), 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (mode !== "auto" || !window.matchMedia) return;
    const mql = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyThemeMode("auto");
    mql.addEventListener("change", onChange);
    return () => mql.removeEventListener("change", onChange);
  }, [mode]);

  const nextMode = THEME_CYCLE[(THEME_CYCLE.indexOf(mode) + 1) % THEME_CYCLE.length];
  const nextLabelKey =
    nextMode === "light"
      ? "theme.switchLight"
      : nextMode === "dark"
        ? "theme.switchDark"
        : "theme.switchAuto";
  const currentLabelKey =
    mode === "light" ? "theme.light" : mode === "dark" ? "theme.dark" : "theme.auto";

  const toggle = (event: MouseEvent<HTMLButtonElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    document.documentElement.style.setProperty(
      "--vt-x",
      `${Math.round(rect.left + rect.width / 2)}px`,
    );
    document.documentElement.style.setProperty(
      "--vt-y",
      `${Math.round(rect.top + rect.height / 2)}px`,
    );

    const commit = () => {
      setMode(nextMode);
      applyThemeMode(nextMode);
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, nextMode);
      } catch {
        // Storage is optional.
      }
    };

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => unknown;
    };

    if (!reducedMotion && typeof doc.startViewTransition === "function") {
      doc.startViewTransition(commit);
    } else {
      commit();
    }
  };

  return (
    <button
      type="button"
      className="theme-switcher ctrl-pill"
      onClick={toggle}
      aria-label={t(nextLabelKey)}
      title={t(nextLabelKey)}
    >
      <span className="theme-orb" aria-hidden="true" />
      <span className="hidden sm:inline">{t(currentLabelKey)}</span>
    </button>
  );
}
