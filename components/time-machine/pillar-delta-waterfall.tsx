"use client";

import { useI18n, type MessageKey } from "@/lib/i18n";
import type { WhatIfEvaluation } from "@/lib/time-machine/what-if";
import { formatSignedNumber } from "./theme-helpers";

interface PillarDeltaWaterfallProps {
  evaluation: WhatIfEvaluation;
}

export function PillarDeltaWaterfall({ evaluation }: PillarDeltaWaterfallProps) {
  const { t } = useI18n();

  const rows = [
    ...evaluation.pillarDeltas.map((item) => ({
      key: item.pillarId,
      label: t(`pillar.${item.pillarId}` as MessageKey),
      delta: item.contributionDelta,
      sublabel:
        item.baselineScore !== null && item.stressedScore !== null
          ? `${item.baselineScore} → ${item.stressedScore}`
          : "—",
    })),
    ...(Math.abs(evaluation.reweightingDelta) >= 0.05
      ? [
          {
            key: "__reweight",
            label: t("tm.whatIf.reweightingRow"),
            delta: evaluation.reweightingDelta,
            sublabel: `${evaluation.baseline.availableInputs} → ${evaluation.stressed.availableInputs}`,
          },
        ]
      : []),
  ];

  const maxAbs = Math.max(2.5, ...rows.map((r) => Math.abs(r.delta)));

  return (
    <section className="rounded-2xl border border-[var(--tm-border)] bg-[var(--tm-surface)] p-5">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-sm font-semibold tracking-tight text-[var(--tm-ink)]">
          {t("tm.whatIf.waterfallTitle")}
        </h3>
        <span className="tm-mono text-[11px] text-[var(--tm-ink-muted)]">Δ pts</span>
      </div>

      <div className="space-y-2.5">
        {rows.map((row) => {
          const widthPct = (Math.abs(row.delta) / maxAbs) * 48;
          const isPositive = row.delta > 0.005;
          const isNegative = row.delta < -0.005;
          const barColor = isPositive
            ? "var(--tm-positive)"
            : isNegative
              ? "var(--tm-danger)"
              : "var(--tm-border-strong)";

          return (
            <div
              key={row.key}
              className="grid grid-cols-[126px_1fr_58px] items-center gap-2.5 text-xs sm:grid-cols-[150px_1fr_62px]"
            >
              <div className="truncate">
                <span className="font-medium text-[var(--tm-ink)]">{row.label}</span>
                <span className="tm-mono ml-1.5 text-[10px] text-[var(--tm-ink-muted)]">
                  {row.sublabel}
                </span>
              </div>

              <div className="relative h-4 rounded-md bg-[var(--tm-elevated)]">
                <div
                  className="absolute top-0 bottom-0 left-1/2 w-px bg-[var(--tm-border-strong)]"
                  aria-hidden="true"
                />
                {(isPositive || isNegative) && (
                  <div
                    className="absolute top-1 bottom-1 rounded-xs transition-all duration-150"
                    style={{
                      left: isPositive ? "50%" : `${50 - widthPct}%`,
                      width: `${Math.max(1.5, widthPct)}%`,
                      backgroundColor: barColor,
                    }}
                  />
                )}
              </div>

              <span
                className="tm-mono text-right font-medium"
                style={{
                  color: isPositive
                    ? "var(--tm-positive)"
                    : isNegative
                      ? "var(--tm-danger)"
                      : "var(--tm-ink-muted)",
                }}
              >
                {formatSignedNumber(row.delta, 1)}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
