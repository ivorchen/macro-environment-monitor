"use client";

import { ArrowUpRight, Info } from "lucide-react";

import { useI18n, type MessageKey } from "@/lib/i18n";
import type { AnalogMatch } from "@/lib/time-machine/analog-matcher";
import { TIME_MACHINE_PILLAR_IDS } from "@/lib/time-machine/types";
import {
  buildRadarGeometry,
  formatIsoDateLocalized,
  formatSignedNumber,
  zoneColorVar,
  zoneMessageKey,
} from "./theme-helpers";

interface AnalogCardsProps {
  analogs: readonly AnalogMatch[];
  queryMode: "replay" | "what-if";
  scrubbedWeekDate: string;
  onJumpToWeek: (weekEndDate: string) => void;
}

export function AnalogCards({
  analogs,
  queryMode,
  scrubbedWeekDate,
  onJumpToWeek,
}: AnalogCardsProps) {
  const { locale, intlLocale, t } = useI18n();

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <section className="rounded-2xl border border-[var(--tm-border)] bg-[var(--tm-surface)] p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="tm-mono inline-flex items-center gap-2 text-[10.5px] font-medium uppercase tracking-[0.12em] text-[var(--tm-ink-muted)]">
              <span className="eyebrow-dot" aria-hidden="true" />
              {queryMode === "what-if"
                ? t("tm.analogs.queryFromWhatIf")
                : t("tm.analogs.queryFromReplay", {
                    date: formatIsoDateLocalized(scrubbedWeekDate, intlLocale),
                  })}
            </p>
            <h2 className="font-display mt-1.5 text-2xl font-semibold tracking-[-0.032em] text-[var(--tm-ink)] sm:text-3xl">
              {t("tm.analogs.title")}
            </h2>
          </div>

          <div className="flex items-center gap-4 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--tm-accent)]">
              <span className="size-2 rounded-full bg-[var(--tm-accent)]" />
              {t("tm.analogs.queryLegend")}
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-[var(--tm-warning)]">
              <span className="size-2 rounded-full bg-[var(--tm-warning)]" />
              {t("tm.analogs.analogLegend")}
            </span>
          </div>
        </div>

        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[var(--tm-border)] bg-[var(--tm-recessed)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--tm-ink-secondary)]">
          <Info className="mt-0.5 size-4 shrink-0 text-[var(--tm-warning)]" />
          <p>{t("tm.analogs.disclaimer", { count: analogs.length })}</p>
        </div>
      </section>

      {/* Top-5 Gallery Grid */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {analogs.map((match, rank) => {
          const zoneColor = zoneColorVar(match.snapshot.score.zone);
          const queryScores = TIME_MACHINE_PILLAR_IDS.map(
            (id) => match.pillarPairs.find((p) => p.pillarId === id)?.queryScore ?? null,
          );
          const analogScores = TIME_MACHINE_PILLAR_IDS.map(
            (id) => match.pillarPairs.find((p) => p.pillarId === id)?.analogScore ?? null,
          );
          const queryRadar = buildRadarGeometry(queryScores, 130, 112, 72);
          const analogRadar = buildRadarGeometry(analogScores, 130, 112, 72);
          const ctx = match.snapshot.marketContext;

          return (
            <article
              key={match.snapshot.weekEndDate}
              className="flex flex-col justify-between rounded-2xl border border-[var(--tm-border)] bg-[var(--tm-surface)] p-5 transition-colors hover:border-[var(--tm-border-strong)]"
            >
              <div>
                {/* Card Header */}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-baseline gap-2">
                      <span className="tm-mono text-xs font-semibold text-[var(--tm-accent)]">
                        #{String(rank + 1).padStart(2, "0")}
                      </span>
                      <h3 className="tm-mono text-lg font-semibold text-[var(--tm-ink)]">
                        {formatIsoDateLocalized(match.snapshot.weekEndDate, intlLocale)}
                      </h3>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span
                        className="tm-mono inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-medium"
                        style={{
                          borderColor: zoneColor,
                          color: zoneColor,
                        }}
                      >
                        {match.snapshot.score.composite ?? "—"} ·{" "}
                        {t(zoneMessageKey(match.snapshot.score.zone))}
                      </span>

                      {match.episode && (
                        <span className="rounded-full border border-[var(--tm-border)] bg-[var(--tm-elevated)] px-2 py-0.5 text-[10px] font-medium text-[var(--tm-ink-secondary)]">
                          {match.episode.shortLabel[locale]}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="tm-mono text-right">
                    <p className="font-sans text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--tm-ink-muted)]">
                      {t("tm.analogs.similarity")}
                    </p>
                    <p
                      className="text-2xl font-semibold"
                      style={{ color: "var(--tm-positive)" }}
                    >
                      {match.similarityPct}%
                    </p>
                    <p className="text-[10px] text-[var(--tm-ink-muted)]">
                      {t("tm.analogs.overlap")} {match.overlappingPillars}/{match.totalPillars}
                    </p>
                  </div>
                </div>

                {/* Radar Comparison Stage */}
                <div className="my-3 rounded-xl border border-[var(--tm-border)] bg-[var(--tm-recessed)] py-1">
                  <svg
                    viewBox="0 0 260 224"
                    className="mx-auto h-auto w-full max-w-[235px]"
                    role="img"
                    aria-label={`${match.snapshot.weekEndDate} radar`}
                  >
                    {queryRadar.rings.map((pts, idx) => (
                      <polygon
                        key={idx}
                        points={pts}
                        fill="none"
                        stroke="var(--tm-border)"
                        strokeWidth={1}
                      />
                    ))}
                    {queryRadar.axes.map((axis) => (
                      <g key={axis.pillarId}>
                        <line
                          x1={130}
                          y1={112}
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
                          className="text-[8.5px]"
                        >
                          {t(`pillar.${axis.pillarId}` as MessageKey)}
                        </text>
                      </g>
                    ))}
                    <polygon
                      points={analogRadar.polygonPoints}
                      fill="var(--tm-warning)"
                      fillOpacity={0.16}
                      stroke="var(--tm-warning)"
                      strokeWidth={1.65}
                    />
                    <polygon
                      points={queryRadar.polygonPoints}
                      fill="var(--tm-accent)"
                      fillOpacity={0.13}
                      stroke="var(--tm-accent)"
                      strokeWidth={1.75}
                      strokeDasharray="3 2"
                    />
                  </svg>
                </div>
              </div>

              <div className="space-y-3">
                {/* Descriptive Forward Outcomes */}
                <div className="tm-mono space-y-2 rounded-xl border border-[var(--tm-border)] bg-[var(--tm-recessed)] p-3 text-xs">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    {[
                      { label: t("tm.analogs.fwd3m"), val: ctx.fwdReturn3mPct },
                      { label: t("tm.analogs.fwd6m"), val: ctx.fwdReturn6mPct },
                      { label: t("tm.analogs.fwd12m"), val: ctx.fwdReturn12mPct },
                    ].map((cell) => (
                      <div key={cell.label}>
                        <p className="font-sans text-[10px] text-[var(--tm-ink-muted)]">
                          {cell.label}
                        </p>
                        <p
                          className="mt-0.5 font-semibold"
                          style={{
                            color:
                              cell.val === null
                                ? "var(--tm-ink-muted)"
                                : cell.val >= 0
                                  ? "var(--tm-positive)"
                                  : "var(--tm-danger)",
                          }}
                        >
                          {formatSignedNumber(cell.val, 1, "%")}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2 border-t border-[var(--tm-border)] pt-2 text-[11px]">
                    <div>
                      <span className="block font-sans text-[9.5px] text-[var(--tm-ink-muted)]">
                        {t("tm.analogs.topSector")}
                      </span>
                      <span style={{ color: "var(--tm-positive)" }}>
                        {ctx.topSector3m
                          ? `${ctx.topSector3m.symbol} ${formatSignedNumber(ctx.topSector3m.returnPct, 1, "%")}`
                          : "—"}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="block font-sans text-[9.5px] text-[var(--tm-ink-muted)]">
                        {t("tm.analogs.worstSector")}
                      </span>
                      <span style={{ color: "var(--tm-danger)" }}>
                        {ctx.worstSector3m
                          ? `${ctx.worstSector3m.symbol} ${formatSignedNumber(ctx.worstSector3m.returnPct, 1, "%")}`
                          : "—"}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onJumpToWeek(match.snapshot.weekEndDate)}
                  className="inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-full border border-[var(--tm-border)] bg-[var(--tm-elevated)] text-xs font-medium text-[var(--tm-ink)] transition-all hover:border-[var(--tm-border-strong)] active:scale-[0.98]"
                >
                  <span>{t("tm.analogs.inspectWeek")}</span>
                  <ArrowUpRight className="size-3.5" />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
