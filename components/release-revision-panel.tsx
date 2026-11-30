"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, ExternalLink, LoaderCircle } from "lucide-react";

import type {
  ReleaseRevisionKey,
  ReleaseRevisionResponse,
  ReleaseRevisionSeries,
} from "@/lib/data/release-revision";
import { useI18n } from "@/lib/i18n";
import { cacheExpiresAt, useAutoRefresh } from "@/lib/use-auto-refresh";

function formatSeriesValue(
  id: ReleaseRevisionKey,
  value: number | null | undefined,
  intlLocale: string,
  signed = false,
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  if (id === "payrolls") {
    const formatted = new Intl.NumberFormat(intlLocale, {
      maximumFractionDigits: 0,
      signDisplay: signed ? "exceptZero" : "auto",
    }).format(value);
    return `${formatted}k`;
  }
  const formatted = new Intl.NumberFormat(intlLocale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    signDisplay: signed ? "exceptZero" : "auto",
  }).format(value);
  return `${formatted}${signed ? " pp" : "%"}`;
}

function formatDate(dateStr: string | null | undefined, intlLocale: string): string {
  if (!dateStr) return "—";
  const ms = Date.parse(`${dateStr}T00:00:00Z`);
  if (!Number.isFinite(ms)) return dateStr;
  return new Intl.DateTimeFormat(intlLocale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(ms));
}

function SeriesCard({
  series,
  intlLocale,
  t,
}: {
  series: ReleaseRevisionSeries;
  intlLocale: string;
  t: ReturnType<typeof useI18n>["t"];
}) {
  const revision = series.revision;
  const revisionColor =
    revision === null || Math.abs(revision) < 0.005
      ? "var(--tm-ink-muted)"
      : revision > 0
        ? "var(--tm-positive)"
        : "var(--tm-danger)";

  return (
    <div className="rounded-xl border border-[var(--tm-border)] bg-[var(--tm-recessed)] p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <p className="text-sm font-semibold text-[var(--tm-ink)]">{series.label}</p>
            <span className="tm-mono rounded-full border border-[var(--tm-border)] bg-[var(--tm-surface)] px-2 py-0.5 text-[10px] text-[var(--tm-ink-muted)]">
              {series.seriesId}
            </span>
          </div>
          <p className="mt-0.5 text-[11px] text-[var(--tm-ink-muted)]">
            {series.releaseName}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {series.releaseIsRevisionOnly ? (
            <span className="rounded-full border border-[var(--tm-warning)]/40 bg-[var(--tm-surface)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--tm-warning)]">
              {t("revisions.revisionOnly")}
            </span>
          ) : (
            series.status === "ready" && (
              <span className="rounded-full border border-[var(--tm-positive)]/40 bg-[var(--tm-surface)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--tm-positive)]">
                {t("revisions.newPeriod")}
              </span>
            )
          )}
          <a
            href={series.sourceUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--tm-accent)] hover:underline"
          >
            {t("revisions.source")}
            <ExternalLink className="size-3" />
          </a>
        </div>
      </div>

      {series.status === "unavailable" ? (
        <p className="mt-4 text-xs text-[var(--tm-warning)]">
          {series.errorMessage ?? t("revisions.unavailable")}
        </p>
      ) : (
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-[var(--tm-border)] bg-[var(--tm-surface)] p-3">
            <p className="tm-mono text-[10px] uppercase tracking-[0.12em] text-[var(--tm-ink-muted)]">
              {t("revisions.release")}
            </p>
            <p className="tm-mono mt-1 text-lg font-semibold text-[var(--tm-ink)]">
              {formatSeriesValue(series.id, series.latest?.value, intlLocale)}
            </p>
            <p className="mt-1 text-[10px] text-[var(--tm-ink-muted)]">
              {formatDate(series.latest?.observationDate, intlLocale)} ·{" "}
              {formatDate(series.latest?.releaseDate, intlLocale)}
            </p>
          </div>

          <div className="rounded-lg border border-[var(--tm-border)] bg-[var(--tm-surface)] p-3">
            <p className="tm-mono text-[10px] uppercase tracking-[0.12em] text-[var(--tm-ink-muted)]">
              {t("revisions.priorRelease")}
            </p>
            <p className="tm-mono mt-1 text-lg font-semibold text-[var(--tm-ink)]">
              {formatSeriesValue(series.id, series.prior?.value, intlLocale)} →{" "}
              {formatSeriesValue(series.id, series.revisedPriorValue, intlLocale)}
            </p>
            <p className="mt-1 text-[10px] text-[var(--tm-ink-muted)]">
              {formatDate(series.revisionObservationDate, intlLocale)} ·{" "}
              {formatDate(series.prior?.releaseDate, intlLocale)}
            </p>
          </div>

          <div className="rounded-lg border border-[var(--tm-border)] bg-[var(--tm-surface)] p-3">
            <p className="tm-mono text-[10px] uppercase tracking-[0.12em] text-[var(--tm-ink-muted)]">
              {t("revisions.revision")}
            </p>
            <p
              className="tm-mono mt-1 text-lg font-semibold"
              style={{ color: revisionColor }}
            >
              {formatSeriesValue(series.id, revision, intlLocale, true)}
            </p>
            <p className="mt-1 text-[10px] text-[var(--tm-ink-muted)]">
              {series.latest?.unit ?? series.prior?.unit ?? ""}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export function ReleaseRevisionPanel() {
  const { intlLocale, t } = useI18n();
  const [payload, setPayload] = useState<ReleaseRevisionResponse | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  const load = useCallback(async (background = false) => {
    try {
      const response = await fetch("/api/release-revisions", { cache: "no-store" });
      if (!response.ok) {
        throw new Error(`Release revisions endpoint returned ${response.status}.`);
      }
      const nextPayload = await response.json() as ReleaseRevisionResponse;
      setPayload(nextPayload);
      setState("ready");
    } catch {
      if (!background) setState("error");
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(false); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  useAutoRefresh(() => void load(true), {
    expiresAt: cacheExpiresAt(payload?.generatedAt),
  });

  return (
    <section aria-labelledby="release-revisions-title">
      <div className="overflow-hidden rounded-2xl border border-[var(--tm-border)] bg-[var(--tm-surface)]">
        <div className="flex flex-col gap-4 border-b border-[var(--tm-border)] p-5 sm:p-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="tm-mono inline-flex items-center gap-2 text-[10.5px] font-medium uppercase tracking-[0.12em] text-[var(--tm-ink-muted)]">
              <span className="eyebrow-dot" aria-hidden="true" />
              {t("revisions.eyebrow")}
            </p>
            <h3
              id="release-revisions-title"
              className="font-display mt-1.5 text-2xl font-semibold tracking-[-0.03em] text-[var(--tm-ink)]"
            >
              {t("revisions.title")}
            </h3>
            <p className="mt-1.5 max-w-3xl text-xs leading-relaxed text-[var(--tm-ink-secondary)]">
              {t("revisions.description")}
            </p>
          </div>
        </div>

        <div className="p-5 sm:p-6">
          {state === "loading" && !payload && (
            <div className="grid min-h-32 place-items-center">
              <LoaderCircle
                className="size-5 animate-spin text-[var(--tm-accent)]"
                aria-label={t("revisions.loading")}
              />
            </div>
          )}

          {state === "error" && !payload && (
            <p className="rounded-xl border border-[var(--tm-danger)]/35 bg-[var(--tm-recessed)] p-4 text-xs text-[var(--tm-danger)]">
              {t("revisions.unavailable")}
            </p>
          )}

          {payload &&
            payload.status === "unavailable" &&
            payload.series.every((s) => s.status === "unavailable") && (
              <div className="grid min-h-32 place-items-center rounded-xl border border-[var(--tm-warning)]/35 bg-[var(--tm-recessed)] p-6 text-center">
                <div>
                  <AlertTriangle className="mx-auto mb-2 size-5 text-[var(--tm-warning)]" />
                  <p className="text-sm font-medium text-[var(--tm-ink)]">
                    {t("revisions.unavailable")}
                  </p>
                  <p className="mt-1 text-xs text-[var(--tm-warning)]">
                    {payload.errorMessage ?? payload.series[0]?.errorMessage}
                  </p>
                </div>
              </div>
            )}

          {payload && payload.series.some((s) => s.status === "ready") && (
            <div className="grid gap-4 lg:grid-cols-2">
              {payload.series.map((series) => (
                <SeriesCard
                  key={series.id}
                  series={series}
                  intlLocale={intlLocale}
                  t={t}
                />
              ))}
            </div>
          )}

          <p className="mt-4 text-[11px] text-[var(--tm-ink-muted)]">
            {t("revisions.footer")}
          </p>
        </div>
      </div>
    </section>
  );
}
