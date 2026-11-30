"use client";

import { RotateCcw } from "lucide-react";

import { useI18n, type MessageKey } from "@/lib/i18n";
import {
  SHOCK_PRESETS,
  WHAT_IF_CONTROLS,
  extractBaselineControlValues,
  type ShockPresetId,
  type WhatIfControlKey,
  type WhatIfEvaluation,
  type WhatIfOverrides,
} from "@/lib/time-machine/what-if";
import type { SnapshotInputs } from "@/lib/time-machine/types";
import type { BaselineSourceMode } from "@/lib/time-machine/url-state";
import { cn } from "@/lib/utils";
import { PillarDeltaWaterfall } from "./pillar-delta-waterfall";
import {
  formatSignedNumber,
  zoneColorVar,
  zoneMessageKey,
} from "./theme-helpers";

interface WhatIfSlidersProps {
  baselineMode: BaselineSourceMode;
  onChangeBaselineMode: (mode: BaselineSourceMode) => void;
  liveAvailable: boolean;
  selectedWeekDate: string;
  baselineInputs: SnapshotInputs;
  overrides: WhatIfOverrides;
  activePreset?: ShockPresetId;
  evaluation: WhatIfEvaluation;
  onChangeOverride: (key: WhatIfControlKey, value: number) => void;
  onClearOverride: (key: WhatIfControlKey) => void;
  onApplyPreset: (presetId: ShockPresetId) => void;
  onResetOverrides: () => void;
}

export function WhatIfSliders({
  baselineMode,
  onChangeBaselineMode,
  liveAvailable,
  selectedWeekDate,
  baselineInputs,
  overrides,
  activePreset,
  evaluation,
  onChangeOverride,
  onClearOverride,
  onApplyPreset,
  onResetOverrides,
}: WhatIfSlidersProps) {
  const { locale, t } = useI18n();
  const baseValues = extractBaselineControlValues(baselineInputs);
  const baseColor = zoneColorVar(evaluation.baseline.zone);
  const stressColor = zoneColorVar(evaluation.stressed.zone);

  const hasOverrides = Object.keys(overrides).length > 0;

  return (
    <div className="grid gap-5 xl:grid-cols-[1.25fr_0.95fr] xl:items-start">
      {/* Left Column: Baseline Toggle, Presets & Tactile Sliders */}
      <div className="overflow-hidden rounded-2xl border border-[var(--tm-border)] bg-[var(--tm-surface)]">
        {/* Baseline & Reset Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--tm-border)] p-5">
          <div className="w-full min-w-0 sm:w-auto">
            <p
              id="what-if-baseline-label"
              className="tm-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--tm-ink-muted)]"
            >
              {t("tm.whatIf.baselineSource")}
            </p>
            <div
              role="group"
              aria-labelledby="what-if-baseline-label"
              className="mt-2 grid gap-1 rounded-xl border border-[var(--tm-border)] bg-[var(--tm-mat)] p-1 sm:inline-grid sm:grid-flow-col sm:rounded-full"
            >
              <button
                type="button"
                aria-pressed={baselineMode === "week"}
                onClick={() => onChangeBaselineMode("week")}
                className={cn(
                  "min-h-10 min-w-0 rounded-lg border px-3 py-1 text-left text-xs font-medium transition-all sm:min-h-0 sm:rounded-full sm:text-center",
                  baselineMode === "week"
                    ? "border-[var(--tm-border-strong)] bg-[var(--tm-pill-active)] text-[var(--tm-ink)] shadow-xs"
                    : "border-transparent text-[var(--tm-ink-muted)] hover:text-[var(--tm-ink)]",
                )}
              >
                {t("tm.whatIf.selectedWeek", { date: selectedWeekDate })}
              </button>
              <button
                type="button"
                aria-pressed={baselineMode === "live"}
                onClick={() => onChangeBaselineMode("live")}
                className={cn(
                  "min-h-10 min-w-0 rounded-lg border px-3 py-1 text-left text-xs font-medium transition-all sm:min-h-0 sm:rounded-full sm:text-center",
                  baselineMode === "live"
                    ? "border-[var(--tm-border-strong)] bg-[var(--tm-pill-active)] text-[var(--tm-ink)] shadow-xs"
                    : "border-transparent text-[var(--tm-ink-muted)] hover:text-[var(--tm-ink)]",
                )}
              >
                {t("tm.whatIf.liveReadings")}
              </button>
            </div>
            {baselineMode === "live" && !liveAvailable && (
              <p className="mt-1.5 text-[11px] text-[var(--tm-warning)]">
                {t("tm.whatIf.liveUnavailable")}
              </p>
            )}
          </div>

          <button
            type="button"
            disabled={!hasOverrides}
            onClick={onResetOverrides}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--tm-border)] bg-[var(--tm-elevated)] px-3.5 text-xs font-medium text-[var(--tm-ink-secondary)] transition-all hover:border-[var(--tm-border-strong)] hover:text-[var(--tm-ink)] disabled:cursor-not-allowed disabled:opacity-40 active:scale-[0.98]"
          >
            <RotateCcw className="size-3.5" />
            <span>{t("tm.whatIf.reset")}</span>
          </button>
        </div>

        {/* Shock Presets Bento */}
        <div className="border-b border-[var(--tm-border)] p-5">
          <p className="tm-mono mb-2.5 text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--tm-ink-muted)]">
            {t("tm.whatIf.presets")}
          </p>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {SHOCK_PRESETS.map((preset) => {
              const selected = activePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onApplyPreset(preset.id)}
                  className={cn(
                    "group rounded-xl border p-3.5 text-left transition-all active:scale-[0.99]",
                    selected
                      ? "border-[var(--tm-accent)] bg-[var(--tm-elevated)]"
                      : "border-[var(--tm-border)] bg-[var(--tm-recessed)] hover:border-[var(--tm-border-strong)] hover:bg-[var(--tm-elevated)]",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[var(--tm-ink)]">
                      {preset.title[locale]}
                    </p>
                    {selected && (
                      <span className="size-2 rounded-full bg-[var(--tm-accent)]" />
                    )}
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[var(--tm-ink-muted)]">
                    {preset.description[locale]}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Sliders Deck */}
        <div className="grid gap-3 p-5 md:grid-cols-2">
          {WHAT_IF_CONTROLS.map((ctrl) => {
            const baseVal = baseValues[ctrl.key];
            const overrideVal = overrides[ctrl.key];
            const isOverridden =
              typeof overrideVal === "number" && Number.isFinite(overrideVal);
            const fallbackMid = Number(((ctrl.min + ctrl.max) / 2).toFixed(2));
            const currentVal = isOverridden
              ? overrideVal
              : baseVal !== null
                ? Math.min(ctrl.max, Math.max(ctrl.min, baseVal))
                : fallbackMid;
            const delta =
              isOverridden && baseVal !== null ? currentVal - baseVal : null;
            const basePct =
              baseVal !== null
                ? Math.min(
                    100,
                    Math.max(0, ((baseVal - ctrl.min) / (ctrl.max - ctrl.min)) * 100),
                  )
                : null;

            return (
              <div
                key={ctrl.key}
                className={cn(
                  "rounded-xl border p-3.5 transition-colors",
                  isOverridden
                    ? "border-[var(--tm-accent)]/60 bg-[var(--tm-elevated)]"
                    : "border-[var(--tm-border)] bg-[var(--tm-recessed)]",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <label
                      htmlFor={`slider-${ctrl.key}`}
                      className="block truncate text-xs font-medium text-[var(--tm-ink)]"
                    >
                      {ctrl.label[locale]}
                    </label>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <span className="tm-mono text-[10px] text-[var(--tm-ink-muted)]">
                        {ctrl.seriesId}
                      </span>
                      {ctrl.isAlphaProxy && (
                        <span className="rounded-full border border-[var(--tm-border)] bg-[var(--tm-surface)] px-1.5 py-0.5 text-[9px] font-medium text-[var(--tm-warning)]">
                          {t("tm.alphaProxyBadge")}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="tm-mono shrink-0 text-right">
                    <span className="text-sm font-semibold text-[var(--tm-ink)]">
                      {currentVal.toFixed(ctrl.step < 1 ? 2 : 0)}
                      <span className="ml-0.5 text-[10px] text-[var(--tm-ink-muted)]">
                        {ctrl.unit}
                      </span>
                    </span>
                    {delta !== null && Math.abs(delta) >= 0.005 && (
                      <p
                        className="text-[10px] font-medium"
                        style={{
                          color: delta > 0 ? "var(--tm-accent)" : "var(--tm-warning)",
                        }}
                      >
                        Δ {formatSignedNumber(delta, ctrl.step < 1 ? 2 : 0)}
                      </p>
                    )}
                  </div>
                </div>

                <div className="relative mt-2.5">
                  {basePct !== null && (
                    <div
                      className="pointer-events-none absolute top-0.5 h-3.5 w-0.5 -translate-x-1/2 rounded-full bg-[var(--tm-warning)]"
                      style={{ left: `${basePct}%` }}
                      title={t("tm.whatIf.baselineTick", {
                        val: baseVal!.toFixed(ctrl.step < 1 ? 2 : 0),
                      })}
                    />
                  )}
                  <input
                    id={`slider-${ctrl.key}`}
                    type="range"
                    min={ctrl.min}
                    max={ctrl.max}
                    step={ctrl.step}
                    value={currentVal}
                    onChange={(e) => onChangeOverride(ctrl.key, Number(e.target.value))}
                    className="tm-slider"
                  />
                </div>

                <div className="tm-mono mt-1 flex items-center justify-between text-[10px] text-[var(--tm-ink-muted)]">
                  <span>
                    {t("tm.whatIf.baselineTick", {
                      val: baseVal !== null ? baseVal.toFixed(ctrl.step < 1 ? 2 : 0) : "—",
                    })}
                  </span>
                  {isOverridden && (
                    <button
                      type="button"
                      onClick={() => onClearOverride(ctrl.key)}
                      className="font-sans text-[11px] font-medium text-[var(--tm-accent)] hover:underline"
                    >
                      {t("tm.whatIf.reset")}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right Sticky Column: Live Score Shift Dial & Waterfall */}
      <div className="space-y-4 xl:sticky xl:top-20">
        <section className="overflow-hidden rounded-2xl border border-[var(--tm-border)] bg-[var(--tm-surface)]">
          <div
            className="h-[2px] w-full transition-colors duration-200"
            style={{ backgroundColor: stressColor }}
          />

          <div className="space-y-4 p-5">
            <div className="tm-mono grid grid-cols-3 items-center gap-3 text-center">
              <div>
                <p className="font-sans text-[11px] font-medium text-[var(--tm-ink-muted)]">
                  {t("tm.whatIf.baselineLabel")}
                </p>
                <p
                  className="mt-1 text-3xl font-semibold"
                  style={{ color: baseColor }}
                >
                  {evaluation.baseline.composite ?? "—"}
                </p>
                <p className="mt-0.5 font-sans text-[11px] text-[var(--tm-ink-secondary)]">
                  {t(zoneMessageKey(evaluation.baseline.zone))}
                </p>
              </div>

              <div className="rounded-xl border border-[var(--tm-border)] bg-[var(--tm-recessed)] px-2 py-3">
                <p className="font-sans text-[10px] font-medium uppercase tracking-[0.1em] text-[var(--tm-ink-muted)]">
                  {t("tm.whatIf.shiftLabel")}
                </p>
                <p
                  className="mt-1 text-2xl font-semibold"
                  style={{
                    color:
                      evaluation.compositeDelta > 0
                        ? "var(--tm-positive)"
                        : evaluation.compositeDelta < 0
                          ? "var(--tm-danger)"
                          : "var(--tm-ink-secondary)",
                  }}
                >
                  {formatSignedNumber(evaluation.exactCompositeDelta, 1)}
                </p>
              </div>

              <div>
                <p className="font-sans text-[11px] font-medium text-[var(--tm-ink-muted)]">
                  {t("tm.whatIf.stressedLabel")}
                </p>
                <p
                  className="mt-1 text-3xl font-semibold"
                  style={{ color: stressColor }}
                >
                  {evaluation.stressed.composite ?? "—"}
                </p>
                <p className="mt-0.5 font-sans text-[11px] text-[var(--tm-ink-secondary)]">
                  {t(zoneMessageKey(evaluation.stressed.zone))}
                </p>
              </div>
            </div>

            <div className="border-t border-[var(--tm-border)] pt-3.5">
              <p className="tm-mono mb-2 text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--tm-ink-muted)]">
                {t("tm.whatIf.triggeredAlerts")}
              </p>
              {evaluation.triggeredBadges.length === 0 ? (
                <p className="text-xs text-[var(--tm-ink-muted)]">
                  {t("tm.whatIf.noAlerts")}
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {evaluation.triggeredBadges.map((badge) => {
                    const badgeColor =
                      badge.severity === "danger"
                        ? "var(--tm-danger)"
                        : badge.severity === "positive"
                          ? "var(--tm-positive)"
                          : "var(--tm-warning)";
                    return (
                      <span
                        key={badge.id}
                        className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium"
                        style={{
                          borderColor: badgeColor,
                          color: badgeColor,
                        }}
                      >
                        <span
                          className="size-1.5 rounded-full"
                          style={{ backgroundColor: badgeColor }}
                        />
                        {t(`tm.alert.${badge.id}` as MessageKey)}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>

        <PillarDeltaWaterfall evaluation={evaluation} />
      </div>
    </div>
  );
}
