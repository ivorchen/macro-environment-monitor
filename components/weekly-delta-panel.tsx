"use client";

import { useMemo } from "react";
import { LoaderCircle } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useI18n, type MessageKey } from "@/lib/i18n";
import type { Pillar } from "@/lib/macro";
import type { RiskScoreComponent, RiskScoreResponse } from "@/lib/risk-score";
import { cn } from "@/lib/utils";

type WeeklyDeltaPanelProps = {
  pillars: readonly Pillar[];
  riskScore: RiskScoreResponse | null;
  riskStatus: "loading" | "ready" | "unavailable";
  weekLabel: string;
};

function signedDelta(delta: number) {
  if (delta > 0) return `+${delta}`;
  if (delta < 0) return `−${Math.abs(delta)}`;
  return "0";
}

function shortDate(value: string, intlLocale: string) {
  return new Intl.DateTimeFormat(intlLocale, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value.slice(0, 10)}T00:00:00Z`));
}

export function WeeklyDeltaPanel({ pillars, riskScore, riskStatus, weekLabel }: WeeklyDeltaPanelProps) {
  const { intlLocale, t } = useI18n();
  const baseline = riskScore?.weeklyBaseline;

  const rows = useMemo(() => {
    const current = new Map(
      (riskScore?.components ?? []).map((item) => [item.id, item.score]),
    );
    return pillars.map((pillar) => {
      const id = pillar.id as RiskScoreComponent["id"];
      const now = current.get(id) ?? null;
      const prior = baseline?.pillars[id] ?? null;
      const delta = now !== null && prior !== null ? now - prior : null;
      return { id: pillar.id, now, prior, delta };
    });
  }, [baseline, pillars, riskScore]);

  const counts = useMemo(
    () =>
      rows.reduce(
        (acc, row) => {
          if (row.delta === null) return acc;
          if (row.delta === 0) acc.unchanged += 1;
          else if (row.delta > 0) acc.improved += 1;
          else acc.weakened += 1;
          return acc;
        },
        { improved: 0, weakened: 0, unchanged: 0 },
      ),
    [rows],
  );

  const compositeDelta =
    baseline && baseline.score !== null && riskScore?.score !== null && riskScore?.score !== undefined
      ? riskScore.score - baseline.score
      : null;

  return (
    <Card className="flex flex-col rounded-2xl border-[var(--tm-border)] bg-[var(--tm-surface)] shadow-none">
      <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
        <div>
          <p className="tm-mono mb-2 inline-flex items-center gap-2 text-[10.5px] font-medium uppercase tracking-[0.1em] text-[var(--tm-ink-muted)]">
            <span className="eyebrow-dot" aria-hidden="true" />
            {t("overview.weeklyDelta")}
          </p>
          <CardTitle className="font-display text-2xl font-semibold tracking-[-0.03em] text-[var(--tm-ink)]">
            {t("overview.whatChanged")}
          </CardTitle>
        </div>
        <Badge
          variant="secondary"
          className="tm-mono shrink-0 rounded-full border border-[var(--tm-border)] bg-[var(--tm-mat)] px-2.5 text-[10.5px] text-[var(--tm-ink-secondary)]"
        >
          {weekLabel}
        </Badge>
      </CardHeader>

      <CardContent className="flex-1">
        {riskStatus === "loading" && !riskScore && (
          <div className="flex flex-col items-center justify-center gap-2 border-t border-[var(--tm-border)] py-10 text-center">
            <LoaderCircle className="size-5 animate-spin text-[var(--tm-accent)]" aria-hidden="true" />
            <p className="text-xs text-[var(--tm-ink-muted)]">{t("overview.weeklyDeltaLoading")}</p>
          </div>
        )}

        {riskStatus !== "loading" && !baseline && (
          <p className="border-t border-[var(--tm-border)] py-6 text-xs text-[var(--tm-ink-muted)]">
            {t("overview.weeklyDeltaUnavailable")}
          </p>
        )}

        {baseline && riskScore && (
          <>
            <div className="divide-y divide-[var(--tm-border)] border-t border-[var(--tm-border)]">
              {rows.map((row) => (
                <div
                  key={row.id}
                  className="grid min-h-[60px] grid-cols-[8px_minmax(0,1fr)_auto] items-center gap-3 py-2"
                >
                  <span
                    className="size-2 rounded-full"
                    style={{
                      backgroundColor:
                        row.delta !== null && row.delta > 0
                          ? "var(--tm-positive)"
                          : row.delta !== null && row.delta < 0
                            ? "var(--tm-danger)"
                            : "var(--tm-ink-muted)",
                    }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[var(--tm-ink)]">
                      {t(`pillar.${row.id}` as MessageKey)}
                    </p>
                    <p className="tm-mono mt-0.5 text-[10.5px] text-[var(--tm-ink-muted)]">
                      {row.prior ?? "—"} → {row.now ?? "—"}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "tm-mono inline-flex min-w-[52px] items-center justify-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
                      row.delta !== null && row.delta > 0 &&
                        "border-[var(--tm-positive)]/35 bg-[var(--tm-positive)]/10 text-[var(--tm-positive)]",
                      row.delta !== null && row.delta < 0 &&
                        "border-[var(--tm-danger)]/35 bg-[var(--tm-danger)]/10 text-[var(--tm-danger)]",
                      (row.delta === null || row.delta === 0) &&
                        "border-[var(--tm-border)] bg-[var(--tm-mat)] text-[var(--tm-ink-muted)]",
                    )}
                  >
                    {row.delta === null ? "—" : signedDelta(row.delta)}
                  </span>
                </div>
              ))}
            </div>

            <div className="tm-mono mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-[var(--tm-border)] bg-[var(--tm-recessed)] px-3 py-2 text-[10.5px] text-[var(--tm-ink-secondary)]">
              <span>
                {t("overview.vsPriorWeek", { date: shortDate(baseline.weekEndDate, intlLocale) })}
                {compositeDelta !== null
                  ? ` · ${t("overview.compositeDelta", { value: signedDelta(compositeDelta) })}`
                  : ""}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-[var(--tm-positive)]" aria-hidden="true" />
                {t("overview.weeklyImproved", { count: counts.improved })}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-[var(--tm-danger)]" aria-hidden="true" />
                {t("overview.weeklyWeakened", { count: counts.weakened })}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-[var(--tm-ink-muted)]" aria-hidden="true" />
                {t("overview.weeklyUnchanged", { count: counts.unchanged })}
              </span>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
