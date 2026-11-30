"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";

import { useI18n } from "@/lib/i18n";
import type { EpisodeBookmark, WeeklyMacroSnapshot } from "@/lib/time-machine/types";
import { cn } from "@/lib/utils";
import {
  formatIsoDateLocalized,
  formatSignedNumber,
  zoneColorVar,
} from "./theme-helpers";

export type ReplaySpeed = "1m" | "6m" | "1y";

const SPEED_WEEKS_PER_SEC: Record<ReplaySpeed, number> = {
  "1m": 4.33,
  "6m": 26,
  "1y": 52,
};

const SVG_W = 1120;
const SVG_H = 356;
const PAD = { left: 44, right: 16, top: 24, bottom: 26 };
const TOP_BAND = { y0: 24, y1: 184 };
const BOT_BAND = { y0: 204, y1: 328 };

interface CrisisScrubberChartProps {
  snapshots: readonly WeeklyMacroSnapshot[];
  episodes: readonly EpisodeBookmark[];
  selectedIndex: number;
  onSelectIndex: (index: number) => void;
}

export function CrisisScrubberChart({
  snapshots,
  episodes,
  selectedIndex,
  onSelectIndex,
}: CrisisScrubberChartProps) {
  const { locale, intlLocale, t } = useI18n();
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<ReplaySpeed>("6m");
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);
  const playIndexRef = useRef(selectedIndex);

  useEffect(() => {
    playIndexRef.current = selectedIndex;
  }, [selectedIndex]);

  useEffect(() => {
    if (!isPlaying || snapshots.length <= 1) return;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const effectiveSpeed = prefersReduced
      ? Math.min(12, SPEED_WEEKS_PER_SEC[speed])
      : SPEED_WEEKS_PER_SEC[speed];

    let rafId = 0;
    let lastTs = performance.now();
    let accum = playIndexRef.current;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1_000);
      lastTs = now;
      accum += dt * effectiveSpeed;
      const nextIdx = Math.floor(accum);
      if (nextIdx >= snapshots.length - 1) {
        onSelectIndex(snapshots.length - 1);
        setIsPlaying(false);
        return;
      }
      if (nextIdx !== playIndexRef.current) {
        playIndexRef.current = nextIdx;
        onSelectIndex(nextIdx);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, onSelectIndex, snapshots.length, speed]);

  const geometry = useMemo(() => {
    const n = snapshots.length;
    if (n === 0) return null;
    const plotW = SVG_W - PAD.left - PAD.right;
    const xAt = (idx: number) =>
      PAD.left + (n === 1 ? plotW / 2 : (idx / (n - 1)) * plotW);
    const yRisk = (score: number) =>
      TOP_BAND.y0 +
      ((100 - Math.min(100, Math.max(0, score))) / 100) * (TOP_BAND.y1 - TOP_BAND.y0);

    const logCloses = snapshots
      .map((s) =>
        s.marketContext.spxClose && s.marketContext.spxClose > 0
          ? Math.log(s.marketContext.spxClose)
          : null,
      )
      .filter((v): v is number => v !== null);
    const minLog = logCloses.length ? Math.min(...logCloses) : Math.log(700);
    const maxLog = logCloses.length ? Math.max(...logCloses) : Math.log(7000);
    const logSpan = Math.max(0.2, maxLog - minLog);
    const ySpx = (close: number) =>
      BOT_BAND.y0 +
      ((maxLog - Math.log(Math.max(1, close))) / logSpan) * (BOT_BAND.y1 - BOT_BAND.y0);
    const yDrawdown = (ddPct: number) => {
      const clamped = Math.min(0, Math.max(-60, ddPct));
      return BOT_BAND.y0 + (Math.abs(clamped) / 60) * (BOT_BAND.y1 - BOT_BAND.y0);
    };

    const riskSegments: string[] = [];
    const riskFillPoints: string[] = [];
    let firstRiskX: number | null = null;
    let lastRiskX: number | null = null;
    let drawingRisk = false;
    for (let i = 0; i < n; i += 1) {
      const comp = snapshots[i].score.composite;
      if (comp === null) {
        drawingRisk = false;
        continue;
      }
      const x = xAt(i);
      const y = yRisk(comp);
      if (firstRiskX === null) firstRiskX = x;
      lastRiskX = x;
      riskSegments.push(`${drawingRisk ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`);
      riskFillPoints.push(`${x.toFixed(1)},${y.toFixed(1)}`);
      drawingRisk = true;
    }

    const riskAreaPath =
      firstRiskX !== null && lastRiskX !== null && riskFillPoints.length > 1
        ? `M${firstRiskX.toFixed(1)},${TOP_BAND.y1} L${riskFillPoints.join(" L")} L${lastRiskX.toFixed(1)},${TOP_BAND.y1} Z`
        : "";

    const spxSegments: string[] = [];
    let drawingSpx = false;
    for (let i = 0; i < n; i += 1) {
      const close = snapshots[i].marketContext.spxClose;
      if (close === null || close <= 0) {
        drawingSpx = false;
        continue;
      }
      spxSegments.push(
        `${drawingSpx ? "L" : "M"}${xAt(i).toFixed(1)},${ySpx(close).toFixed(1)}`,
      );
      drawingSpx = true;
    }

    const ddPoints: string[] = [];
    for (let i = 0; i < n; i += 1) {
      const dd = snapshots[i].marketContext.spxDrawdownPct ?? 0;
      ddPoints.push(`${xAt(i).toFixed(1)},${yDrawdown(dd).toFixed(1)}`);
    }
    const drawdownAreaPath =
      ddPoints.length > 0
        ? `M${xAt(0).toFixed(1)},${BOT_BAND.y0} L${ddPoints.join(" L")} L${xAt(n - 1).toFixed(1)},${BOT_BAND.y0} Z`
        : "";

    const yearTicks: Array<{ year: string; x: number }> = [];
    let lastYear = "";
    for (let i = 0; i < n; i += 1) {
      const yr = snapshots[i].weekEndDate.slice(0, 4);
      if (yr !== lastYear) {
        lastYear = yr;
        if (Number(yr) % 2 === 0) {
          yearTicks.push({ year: yr, x: xAt(i) });
        }
      }
    }

    const episodeBands = episodes
      .map((ep) => {
        const startIdx = snapshots.findIndex((s) => s.weekEndDate >= ep.startDate);
        let endIdx = -1;
        for (let i = n - 1; i >= 0; i -= 1) {
          if (snapshots[i].weekEndDate <= ep.endDate) {
            endIdx = i;
            break;
          }
        }
        if (startIdx < 0 || endIdx < startIdx) return null;
        const x0 = xAt(startIdx);
        const x1 = xAt(endIdx);
        return {
          ...ep,
          x: x0,
          width: Math.max(4, x1 - x0),
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    return {
      plotW,
      xAt,
      yRisk,
      ySpx,
      riskPath: riskSegments.join(" "),
      riskAreaPath,
      spxPath: spxSegments.join(" "),
      drawdownAreaPath,
      yearTicks,
      episodeBands,
    };
  }, [episodes, snapshots]);

  const scrubToClientX = useCallback(
    (clientX: number) => {
      const svg = svgRef.current;
      if (!svg || snapshots.length === 0) return;
      const rect = svg.getBoundingClientRect();
      if (rect.width <= 0) return;
      const svgX = ((clientX - rect.left) / rect.width) * SVG_W;
      const plotW = SVG_W - PAD.left - PAD.right;
      const ratio = Math.min(1, Math.max(0, (svgX - PAD.left) / plotW));
      const nextIndex = Math.round(ratio * (snapshots.length - 1));
      onSelectIndex(nextIndex);
    },
    [onSelectIndex, snapshots.length],
  );

  const jumpToDate = useCallback(
    (targetDate: string) => {
      setIsPlaying(false);
      if (snapshots.length === 0) return;
      let idx = snapshots.findIndex((s) => s.weekEndDate >= targetDate);
      if (idx < 0) idx = snapshots.length - 1;
      onSelectIndex(idx);
    },
    [onSelectIndex, snapshots],
  );

  const currentSnap = snapshots[selectedIndex];
  const cursorX = geometry ? geometry.xAt(selectedIndex) : PAD.left;
  const cursorScore = currentSnap?.score.composite;
  const cursorColor = zoneColorVar(currentSnap?.score.zone ?? "mixed");

  return (
    <section className="overflow-hidden rounded-2xl border border-[var(--tm-border)] bg-[var(--tm-surface)]">
      {/* Top Toolbar */}
      <div className="flex flex-col gap-3 border-b border-[var(--tm-border)] px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="tm-mono text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--tm-ink-muted)]">
            {t("tm.riskSeriesLabel")} · {t("tm.spxSeriesLabel")}
          </p>
          <h2 className="mt-0.5 text-base font-semibold tracking-tight text-[var(--tm-ink)]">
            {t("tm.chartTitle")}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Transport Cluster */}
          <div className="inline-flex items-center gap-1 rounded-full border border-[var(--tm-border)] bg-[var(--tm-elevated)] p-1">
            <button
              type="button"
              aria-label={t("tm.prevWeek")}
              onClick={() => {
                setIsPlaying(false);
                onSelectIndex(Math.max(0, selectedIndex - 1));
              }}
              className="grid size-7 place-items-center rounded-full text-[var(--tm-ink-secondary)] transition-colors hover:bg-[var(--tm-surface)] hover:text-[var(--tm-ink)] active:scale-95"
            >
              <ChevronLeft className="size-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (!isPlaying && selectedIndex >= snapshots.length - 1) {
                  onSelectIndex(0);
                }
                setIsPlaying((prev) => !prev);
              }}
              className="inline-flex h-7 items-center gap-1.5 rounded-full bg-[var(--tm-cta-bg)] px-3.5 text-xs font-medium text-[var(--tm-cta-fg)] transition-transform hover:opacity-90 active:scale-[0.97]"
            >
              {isPlaying ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
              <span>{isPlaying ? t("tm.pause") : t("tm.play")}</span>
            </button>

            <button
              type="button"
              aria-label={t("tm.nextWeek")}
              onClick={() => {
                setIsPlaying(false);
                onSelectIndex(Math.min(snapshots.length - 1, selectedIndex + 1));
              }}
              className="grid size-7 place-items-center rounded-full text-[var(--tm-ink-secondary)] transition-colors hover:bg-[var(--tm-surface)] hover:text-[var(--tm-ink)] active:scale-95"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>

          {/* Speed Segmented Pills */}
          <div
            className="inline-flex items-center rounded-full border border-[var(--tm-border)] bg-[var(--tm-elevated)] p-1"
            role="group"
            aria-label={t("tm.replaySpeed")}
          >
            {(["1m", "6m", "1y"] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setSpeed(option)}
                className={cn(
                  "tm-mono rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors",
                  speed === option
                    ? "bg-[var(--tm-surface)] text-[var(--tm-ink)] shadow-xs"
                    : "text-[var(--tm-ink-muted)] hover:text-[var(--tm-ink)]",
                )}
              >
                {t(`tm.speed.${option}`)}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="space-y-3 p-4 sm:p-5">
        {/* Crisis Quick-Jump Bookmarks */}
        <div className="flex flex-wrap items-center gap-1.5">
          {episodes.map((ep) => {
            const active =
              currentSnap &&
              currentSnap.weekEndDate >= ep.startDate &&
              currentSnap.weekEndDate <= ep.endDate;
            return (
              <button
                key={ep.id}
                type="button"
                onClick={() => jumpToDate(ep.focusWeekEndDate)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium transition-all active:scale-[0.98]",
                  active
                    ? "border-[var(--tm-cta-bg)] bg-[var(--tm-cta-bg)] text-[var(--tm-cta-fg)]"
                    : "border-[var(--tm-border)] bg-[var(--tm-elevated)] text-[var(--tm-ink-secondary)] hover:border-[var(--tm-border-strong)] hover:text-[var(--tm-ink)]",
                )}
              >
                <span
                  className="size-1.5 rounded-full"
                  style={{ backgroundColor: ep.accentColor }}
                  aria-hidden="true"
                />
                {ep.shortLabel[locale]}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              onSelectIndex(Math.max(0, snapshots.length - 1));
            }}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium transition-all active:scale-[0.98]",
              selectedIndex === snapshots.length - 1
                ? "border-[var(--tm-cta-bg)] bg-[var(--tm-cta-bg)] text-[var(--tm-cta-fg)]"
                : "border-[var(--tm-border)] bg-[var(--tm-elevated)] text-[var(--tm-ink-secondary)] hover:border-[var(--tm-border-strong)] hover:text-[var(--tm-ink)]",
            )}
          >
            <span
              className="size-1.5 rounded-full bg-[var(--tm-positive)]"
              aria-hidden="true"
            />
            {t("tm.todayBookmark")}
          </button>
        </div>

        {/* Dual-Band SVG Stage */}
        <div className="relative select-none overflow-hidden rounded-xl border border-[var(--tm-border)] bg-[var(--tm-recessed)] p-2">
          {geometry && currentSnap && (
            <svg
              ref={svgRef}
              viewBox={`0 0 ${SVG_W} ${SVG_H}`}
              className="h-auto w-full touch-none cursor-crosshair"
              role="img"
              aria-label={t("tm.chartTitle")}
              onPointerDown={(e) => {
                draggingRef.current = true;
                setIsPlaying(false);
                e.currentTarget.setPointerCapture(e.pointerId);
                scrubToClientX(e.clientX);
              }}
              onPointerMove={(e) => {
                if (!draggingRef.current) return;
                scrubToClientX(e.clientX);
              }}
              onPointerUp={(e) => {
                draggingRef.current = false;
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }
              }}
            >
              <defs>
                <linearGradient id="tm-risk-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--tm-accent)" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="var(--tm-accent)" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {/* Episode shaded markers */}
              {geometry.episodeBands.map((ep) => (
                <rect
                  key={ep.id}
                  x={ep.x}
                  y={TOP_BAND.y0}
                  width={ep.width}
                  height={BOT_BAND.y1 - TOP_BAND.y0}
                  fill={ep.accentColor}
                  fillOpacity={0.07}
                />
              ))}

              {/* Risk band horizontal gridlines */}
              {[20, 40, 60, 80].map((level) => {
                const y = geometry.yRisk(level);
                return (
                  <g key={level}>
                    <line
                      x1={PAD.left}
                      y1={y}
                      x2={SVG_W - PAD.right}
                      y2={y}
                      stroke="var(--tm-border)"
                      strokeDasharray="3 4"
                      strokeWidth={1}
                    />
                    <text
                      x={PAD.left - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      fill="var(--tm-ink-muted)"
                      className="tm-mono text-[10px]"
                    >
                      {level}
                    </text>
                  </g>
                );
              })}

              {/* Band divider */}
              <line
                x1={PAD.left}
                y1={(TOP_BAND.y1 + BOT_BAND.y0) / 2}
                x2={SVG_W - PAD.right}
                y2={(TOP_BAND.y1 + BOT_BAND.y0) / 2}
                stroke="var(--tm-border)"
                strokeWidth={1}
              />

              {/* Drawdown shaded troughs */}
              {geometry.drawdownAreaPath && (
                <path
                  d={geometry.drawdownAreaPath}
                  fill="var(--tm-danger)"
                  fillOpacity={0.13}
                />
              )}

              {/* Risk Score gradient fill + stroke */}
              {geometry.riskAreaPath && (
                <path d={geometry.riskAreaPath} fill="url(#tm-risk-fill)" />
              )}
              {geometry.riskPath && (
                <path
                  d={geometry.riskPath}
                  fill="none"
                  stroke="var(--tm-accent)"
                  strokeWidth={1.85}
                  strokeLinejoin="round"
                />
              )}

              {/* S&P 500 log line */}
              {geometry.spxPath && (
                <path
                  d={geometry.spxPath}
                  fill="none"
                  stroke="var(--tm-positive)"
                  strokeWidth={1.5}
                  strokeLinejoin="round"
                />
              )}

              {/* Bottom band labels */}
              <text
                x={PAD.left - 8}
                y={BOT_BAND.y0 + 10}
                textAnchor="end"
                fill="var(--tm-ink-muted)"
                className="tm-mono text-[9px]"
              >
                SPX
              </text>
              <text
                x={PAD.left - 8}
                y={BOT_BAND.y1}
                textAnchor="end"
                fill="var(--tm-danger)"
                fillOpacity={0.85}
                className="tm-mono text-[9px]"
              >
                -60%
              </text>

              {/* Year ticks */}
              {geometry.yearTicks.map((tick) => (
                <g key={tick.year}>
                  <line
                    x1={tick.x}
                    y1={BOT_BAND.y1}
                    x2={tick.x}
                    y2={BOT_BAND.y1 + 4}
                    stroke="var(--tm-border-strong)"
                  />
                  <text
                    x={tick.x}
                    y={SVG_H - 6}
                    textAnchor="middle"
                    fill="var(--tm-ink-muted)"
                    className="tm-mono text-[10px]"
                  >
                    {tick.year}
                  </text>
                </g>
              ))}

              {/* Active playhead cursor */}
              <line
                x1={cursorX}
                y1={TOP_BAND.y0 - 4}
                x2={cursorX}
                y2={BOT_BAND.y1}
                stroke={cursorColor}
                strokeWidth={1.6}
              />

              {/* Floating week pill */}
              <g
                transform={`translate(${Math.min(SVG_W - 96, Math.max(PAD.left + 40, cursorX))}, 12)`}
              >
                <rect
                  x={-40}
                  y={-10}
                  width={80}
                  height={16}
                  rx={8}
                  fill="var(--tm-cta-bg)"
                />
                <text
                  x={0}
                  y={1}
                  textAnchor="middle"
                  fill="var(--tm-cta-fg)"
                  className="tm-mono text-[9px] font-medium"
                >
                  {currentSnap.weekEndDate}
                </text>
              </g>

              {cursorScore !== null && cursorScore !== undefined && (
                <circle
                  cx={cursorX}
                  cy={geometry.yRisk(cursorScore)}
                  r={4.5}
                  fill={cursorColor}
                  stroke="var(--tm-surface)"
                  strokeWidth={2}
                />
              )}

              {currentSnap.marketContext.spxClose !== null && (
                <circle
                  cx={cursorX}
                  cy={geometry.ySpx(currentSnap.marketContext.spxClose)}
                  r={4}
                  fill="var(--tm-positive)"
                  stroke="var(--tm-surface)"
                  strokeWidth={1.75}
                />
              )}
            </svg>
          )}
        </div>

        {/* Synchronized Scrubber & Tabular HUD */}
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-4">
          <input
            type="range"
            min={0}
            max={Math.max(0, snapshots.length - 1)}
            value={selectedIndex}
            aria-label={t("tm.chartTitle")}
            onChange={(e) => {
              setIsPlaying(false);
              onSelectIndex(Number(e.target.value));
            }}
            className="tm-slider flex-1"
          />
          {currentSnap && (
            <div className="tm-mono flex shrink-0 flex-wrap items-center gap-2.5 text-xs">
              <span className="text-[var(--tm-ink-secondary)]">
                {formatIsoDateLocalized(currentSnap.weekEndDate, intlLocale)}
              </span>
              <span
                className="rounded-full border px-2.5 py-0.5 text-[11px] font-semibold"
                style={{
                  borderColor: cursorColor,
                  color: cursorColor,
                }}
              >
                {currentSnap.score.composite ?? "—"}/100
              </span>
              <span className="text-[var(--tm-ink-muted)]">
                SPX {currentSnap.marketContext.spxClose?.toFixed(0) ?? "—"} (
                {formatSignedNumber(currentSnap.marketContext.spxDrawdownPct, 1, "%")})
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
