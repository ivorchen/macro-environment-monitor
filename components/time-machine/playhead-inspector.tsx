"use client";

import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Info } from "lucide-react";

import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useI18n, type MessageKey } from "@/lib/i18n";
import {
  ALPHA_PROXY_PILLAR_IDS,
  SECTOR_ETF_SYMBOLS,
  TIME_MACHINE_INPUT_KEYS,
  TIME_MACHINE_PILLAR_IDS,
  type HistoricalAnnotation,
  type WeeklyMacroSnapshot,
} from "@/lib/time-machine/types";
import { cn } from "@/lib/utils";
import {
  buildRadarGeometry,
  formatIsoDateLocalized,
  formatSignedNumber,
  zoneColorVar,
  zoneMessageKey,
} from "./theme-helpers";

interface PlayheadInspectorProps {
  snapshot: WeeklyMacroSnapshot;
  annotations: readonly HistoricalAnnotation[];
}

const ALPHA_PROXY_SET = new Set<string>(ALPHA_PROXY_PILLAR_IDS);

export function PlayheadInspector({ snapshot, annotations }: PlayheadInspectorProps) {
  const { locale, intlLocale, t } = useI18n();
  const [showProvenance, setShowProvenance] = useState(false);

  const annotation = useMemo(() => {
    return (
      annotations.find(
        (item) =>
          snapshot.weekEndDate >= item.startDate && snapshot.weekEndDate <= item.endDate,
      ) ?? null
    );
  }, [annotations, snapshot.weekEndDate]);

  const zoneColor = zoneColorVar(snapshot.score.zone);
  const scoreVal = snapshot.score.composite;
  const gaugeCircumference = 2 * Math.PI * 44;
  const gaugeProgress =
    scoreVal !== null ? (Math.min(100, Math.max(0, scoreVal)) / 100) * gaugeCircumference : 0;

  const radar = useMemo(() => {
    const scores = TIME_MACHINE_PILLAR_IDS.map((id) => snapshot.score.pillars[id].score);
    return buildRadarGeometry(scores, 145, 130, 86);
  }, [snapshot.score.pillars]);

  const sectorBars = useMemo(() => {
    return SECTOR_ETF_SYMBOLS.map((sym) => ({
      symbol: sym,
      value: snapshot.marketContext.sectorRel20d[sym],
    }))
      .filter(
        (item): item is { symbol: (typeof SECTOR_ETF_SYMBOLS)[number]; value: number } =>
          item.value !== null && Number.isFinite(item.value),
      )
      .sort((a, b) => b.value - a.value);
  }, [snapshot.marketContext.sectorRel20d]);

  const maxAbsSector = Math.max(4, ...sectorBars.map((item) => Math.abs(item.value)));

  return (
    <div className="space-y-4">
      {/* Gallery-Mat Regime Hero Card */}
      <section className="relative overflow-hidden rounded-[24px] border border-[var(--tm-border)] bg-[var(--tm-mat)] p-5 sm:p-6">
        <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr] lg:items-center">
          {/* Left: Narrative & Provenance Chips */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="tm-mono inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--tm-ink-muted)]">
                <span className="eyebrow-dot" aria-hidden="true" />
                {t("tm.weekEnding", {
                  date: formatIsoDateLocalized(snapshot.weekEndDate, intlLocale),
                })}
              </span>

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    className="tm-mono inline-flex items-center gap-1 rounded-full border border-[var(--tm-border)] bg-[var(--tm-surface)] px-2.5 py-0.5 text-[11px] text-[var(--tm-ink-secondary)] transition-colors hover:border-[var(--tm-border-strong)]"
                  >
                    {t("tm.coveragePill", {
                      used: snapshot.score.availableInputs,
                      expected: snapshot.score.expectedInputs,
                      pct: snapshot.score.coverage,
                    })}
                    <Info className="size-3 opacity-70" />
                  </button>
                </TooltipTrigger>
                <TooltipContent className="max-w-xs text-xs">
                  {snapshot.score.missingKeys.length === 0 ? (
                    <span>{t("tm.noneMissing")}</span>
                  ) : (
                    <div>
                      <p className="font-semibold">{t("tm.missingInputs")}:</p>
                      <p className="mt-1 font-mono text-[11px] opacity-90">
                        {snapshot.score.missingKeys.join(", ")}
                      </p>
                    </div>
                  )}
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--tm-border)] bg-[var(--tm-surface)] px-2.5 py-0.5 text-[11px] text-[var(--tm-ink-muted)] transition-colors hover:border-[var(--tm-border-strong)] hover:text-[var(--tm-ink)]"
                  >
                    {t("tm.lagBadge")}
                    <Info className="size-3 opacity-70" />
                  </button>
                </TooltipTrigger>
                <TooltipContent className="max-w-xs text-xs">
                  {t("tm.lagTooltip")}
                </TooltipContent>
              </Tooltip>
            </div>

            <div className="max-w-2xl space-y-2">
              <h2 className="font-display text-2xl font-semibold leading-[1.1] tracking-[-0.032em] text-[var(--tm-ink)] sm:text-3xl">
                {annotation ? annotation.headline[locale] : t("tm.title")}
              </h2>
              <p className="text-[14px] leading-relaxed text-[var(--tm-ink-secondary)]">
                {annotation ? annotation.detail[locale] : t("tm.subtitle")}
              </p>
            </div>
          </div>

          {/* Right: Sculpted Score Instrument & SPX Context */}
          <div className="flex flex-wrap items-center justify-between gap-5 rounded-2xl border border-[var(--tm-border)] bg-[var(--tm-surface)] p-5 sm:flex-nowrap">
            <div className="flex items-center gap-4">
              <div className="relative grid size-24 shrink-0 place-items-center">
                <svg viewBox="0 0 100 100" className="size-24 -rotate-90">
                  <circle
                    cx="50"
                    cy="50"
                    r="44"
                    fill="none"
                    stroke="var(--tm-border)"
                    strokeWidth="6"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r="44"
                    fill="none"
                    stroke={zoneColor}
                    strokeWidth="6"
                    strokeLinecap="round"
                    strokeDasharray={`${gaugeProgress.toFixed(1)} ${gaugeCircumference.toFixed(1)}`}
                    className="transition-[stroke-dasharray] duration-300"
                  />
                </svg>
                <span
                  className="tm-mono absolute text-3xl font-semibold tracking-tight"
                  style={{ color: zoneColor }}
                >
                  {scoreVal ?? "—"}
                </span>
              </div>

              <div className="shrink-0">
                <span
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium"
                  style={{
                    borderColor: zoneColor,
                    color: zoneColor,
                  }}
                >
                  <span
                    className="size-1.5 rounded-full"
                    style={{ backgroundColor: zoneColor }}
                  />
                  {t(zoneMessageKey(snapshot.score.zone))}
                </span>
                <p className="tm-mono mt-1.5 text-[11px] text-[var(--tm-ink-muted)]">
                  macro-risk-v2-alpha
                </p>
              </div>
            </div>

            <div className="tm-mono flex shrink-0 items-center gap-6 border-t border-[var(--tm-border)] pt-3 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
              <div className="whitespace-nowrap">
                <p className="text-[10px] uppercase tracking-[0.12em] text-[var(--tm-ink-muted)]">
                  {t("tm.spxClose")}
                </p>
                <p className="mt-1 text-lg font-semibold text-[var(--tm-ink)]">
                  {snapshot.marketContext.spxClose?.toLocaleString(intlLocale, {
                    maximumFractionDigits: 2,
                  }) ?? "—"}
                </p>
              </div>
              <div className="whitespace-nowrap">
                <p className="text-[10px] uppercase tracking-[0.12em] text-[var(--tm-ink-muted)]">
                  {t("tm.drawdown")}
                </p>
                <p
                  className="mt-1 text-lg font-semibold"
                  style={{
                    color:
                      (snapshot.marketContext.spxDrawdownPct ?? 0) <= -15
                        ? "var(--tm-danger)"
                        : "var(--tm-ink)",
                  }}
                >
                  {formatSignedNumber(snapshot.marketContext.spxDrawdownPct, 1, "%")}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Middle Row: 9-Pillar Radar + Bars & Sector Relative Strength */}
      <div className="grid gap-4 lg:grid-cols-[1.35fr_0.95fr]">
        {/* 9-Pillar Radar + Heatmap */}
        <section className="flex flex-col justify-between rounded-2xl border border-[var(--tm-border)] bg-[var(--tm-surface)] p-5">
          <div>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold tracking-tight text-[var(--tm-ink)]">
                {t("tm.pillarBreakdown")}
              </h3>
              <span className="tm-mono text-[11px] text-[var(--tm-ink-muted)]">
                0–100
              </span>
            </div>

            <div className="grid gap-5 md:grid-cols-[260px_1fr] md:items-center">
              <svg
                viewBox="0 0 290 260"
                className="mx-auto h-auto w-full max-w-[260px]"
                role="img"
                aria-label={t("tm.pillarBreakdown")}
              >
                {radar.rings.map((pts, idx) => (
                  <polygon
                    key={idx}
                    points={pts}
                    fill="none"
                    stroke="var(--tm-border)"
                    strokeWidth={1}
                  />
                ))}
                {radar.axes.map((axis) => (
                  <g key={axis.pillarId}>
                    <line
                      x1={145}
                      y1={130}
                      x2={axis.x2}
                      y2={axis.y2}
                      stroke="var(--tm-border)"
                      strokeWidth={1}
                    />
                    <text
                      x={axis.lx}
                      y={axis.ly + 3}
                      textAnchor="middle"
                      fill="var(--tm-ink-muted)"
                      className="text-[9px] font-medium"
                    >
                      {t(`pillar.${axis.pillarId}` as MessageKey)}
                    </text>
                  </g>
                ))}
                <polygon
                  points={radar.polygonPoints}
                  fill={zoneColor}
                  fillOpacity={0.18}
                  stroke={zoneColor}
                  strokeWidth={1.85}
                />
                {radar.dots.map((dot) => (
                  <circle
                    key={dot.pillarId}
                    cx={dot.x}
                    cy={dot.y}
                    r={3}
                    fill={zoneColor}
                  />
                ))}
              </svg>

              <div className="space-y-2.5 md:border-l md:border-dashed md:border-[var(--tm-border)] md:pl-5">
                {TIME_MACHINE_PILLAR_IDS.map((pillarId) => {
                  const p = snapshot.score.pillars[pillarId];
                  const isProxy = ALPHA_PROXY_SET.has(pillarId);
                  const barColor =
                    p.score === null
                      ? "var(--tm-border)"
                      : p.score >= 60
                        ? "var(--tm-positive)"
                        : p.score <= 40
                          ? "var(--tm-danger)"
                          : "var(--tm-accent)";
                  return (
                    <div key={pillarId} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1.5">
                          <span className="font-medium text-[var(--tm-ink)]">
                            {t(`pillar.${pillarId}` as MessageKey)}
                          </span>
                          {isProxy && (
                            <span className="rounded-full border border-[var(--tm-border)] bg-[var(--tm-elevated)] px-1.5 py-0.5 text-[9px] font-medium text-[var(--tm-warning)]">
                              {t("tm.alphaProxyBadge")}
                            </span>
                          )}
                        </div>
                        <span className="tm-mono text-xs text-[var(--tm-ink-secondary)]">
                          <strong className="font-semibold text-[var(--tm-ink)]">
                            {p.score ?? "—"}
                          </strong>{" "}
                          <span className="text-[10px] text-[var(--tm-ink-muted)]">
                            ({p.availableCount}/{p.expectedCount})
                          </span>
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-[var(--tm-elevated)]">
                        <div
                          className="h-full rounded-full transition-all duration-200"
                          style={{
                            width: `${p.score ?? 0}%`,
                            backgroundColor: barColor,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <p className="mt-4 border-t border-[var(--tm-border)] pt-3 text-[11px] leading-relaxed text-[var(--tm-ink-muted)]">
            {t("tm.alphaProxyNote")}
          </p>
        </section>

        {/* Sector Relative Strength */}
        <section className="rounded-2xl border border-[var(--tm-border)] bg-[var(--tm-surface)] p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-semibold tracking-tight text-[var(--tm-ink)]">
              {t("tm.sectorRelTitle")}
            </h3>
            <span className="tm-mono text-[11px] text-[var(--tm-ink-muted)]">vs SPY</span>
          </div>

          {sectorBars.length === 0 ? (
            <p className="py-16 text-center text-xs text-[var(--tm-ink-muted)]">
              {t("tm.sectorRelEmpty")}
            </p>
          ) : (
            <div className="space-y-2">
              {sectorBars.map((item) => {
                const pctWidth = (Math.abs(item.value) / maxAbsSector) * 48;
                const positive = item.value >= 0;
                return (
                  <div
                    key={item.symbol}
                    className="grid grid-cols-[44px_1fr_62px] items-center gap-2.5 text-xs"
                  >
                    <span className="tm-mono font-semibold text-[var(--tm-ink)]">
                      {item.symbol}
                    </span>
                    <div className="relative h-4 rounded-md bg-[var(--tm-elevated)]">
                      <div
                        className="absolute top-0 bottom-0 left-1/2 w-px bg-[var(--tm-border-strong)]"
                        aria-hidden="true"
                      />
                      <div
                        className="absolute top-1 bottom-1 rounded-xs transition-all duration-200"
                        style={{
                          left: positive ? "50%" : `${50 - pctWidth}%`,
                          width: `${pctWidth}%`,
                          backgroundColor: positive
                            ? "var(--tm-positive)"
                            : "var(--tm-danger)",
                        }}
                      />
                    </div>
                    <span
                      className="tm-mono text-right font-medium"
                      style={{
                        color: positive ? "var(--tm-positive)" : "var(--tm-danger)",
                      }}
                    >
                      {formatSignedNumber(item.value, 2, "%")}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Collapsible Input Observations & Lag Provenance */}
      <section className="overflow-hidden rounded-2xl border border-[var(--tm-border)] bg-[var(--tm-surface)]">
        <div className="flex items-center justify-between px-5 py-3.5">
          <h3 className="text-sm font-semibold tracking-tight text-[var(--tm-ink)]">
            {t("tm.provenanceTitle")}
          </h3>
          <button
            type="button"
            onClick={() => setShowProvenance((prev) => !prev)}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--tm-border)] bg-[var(--tm-elevated)] px-3 text-xs font-medium text-[var(--tm-ink-secondary)] transition-colors hover:border-[var(--tm-border-strong)] hover:text-[var(--tm-ink)]"
          >
            <span>
              {showProvenance
                ? t("tm.hideProvenance")
                : t("tm.showProvenance", { count: TIME_MACHINE_INPUT_KEYS.length })}
            </span>
            {showProvenance ? (
              <ChevronUp className="size-3.5" />
            ) : (
              <ChevronDown className="size-3.5" />
            )}
          </button>
        </div>

        {showProvenance && (
          <div className="overflow-x-auto border-t border-[var(--tm-border)] px-5 py-3">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="tm-mono border-b border-[var(--tm-border)] text-[10px] uppercase tracking-[0.12em] text-[var(--tm-ink-muted)]">
                  <th className="py-2 pr-4 font-medium">{t("tm.colIndicator")}</th>
                  <th className="py-2 pr-6 text-right font-medium">{t("tm.colValue")}</th>
                  <th className="py-2 pr-4 font-medium">{t("tm.colObsDate")}</th>
                  <th className="py-2 pr-4 font-medium">{t("tm.colAvailDate")}</th>
                  <th className="py-2 font-medium">{t("tm.colLag")}</th>
                </tr>
              </thead>
              <tbody className="tm-mono divide-y divide-[var(--tm-border)] text-[11px]">
                {TIME_MACHINE_INPUT_KEYS.map((key) => {
                  const entry = snapshot.inputs[key];
                  return (
                    <tr
                      key={key}
                      className="transition-colors hover:bg-[var(--tm-elevated)]/60"
                    >
                      <td className="py-2 pr-4 text-[var(--tm-ink)]">
                        {key}{" "}
                        <span className="text-[10px] text-[var(--tm-ink-muted)]">
                          ({entry.seriesId})
                        </span>
                      </td>
                      <td className="py-2 pr-6 text-right font-semibold text-[var(--tm-ink)]">
                        {entry.value !== null ? entry.value.toFixed(2) : "—"}
                      </td>
                      <td className="py-2 pr-4 text-[var(--tm-ink-secondary)]">
                        {entry.observationDate ?? "—"}
                      </td>
                      <td className="py-2 pr-4 text-[var(--tm-ink-secondary)]">
                        {entry.effectiveAvailableDate ?? "—"}
                      </td>
                      <td className="py-2">
                        <span
                          className={cn(
                            "inline-block rounded-full border px-2 py-0.5 font-sans text-[10px] font-medium",
                            entry.lagAdjusted
                              ? "border-[var(--tm-warning)]/35 bg-[var(--tm-elevated)] text-[var(--tm-warning)]"
                              : "border-[var(--tm-border)] bg-[var(--tm-elevated)] text-[var(--tm-ink-muted)]",
                          )}
                        >
                          {entry.lagAdjusted ? t("tm.lagAdjusted") : t("tm.marketClose")}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
