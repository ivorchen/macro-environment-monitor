"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  ExternalLink,
  LoaderCircle,
  RefreshCw,
  Server,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { IndicatorApiResponse, IndicatorReading } from "@/lib/data/types";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import { useAutoRefresh } from "@/lib/use-auto-refresh";

function freshnessClasses(reading: IndicatorReading) {
  if (reading.freshness === "fresh") return "border-[#a9c6b8] bg-[#e4efe8] text-[#155b43]";
  if (reading.freshness === "stale") return "border-[#dfcfaa] bg-[#f5ecd8] text-[#805c22]";
  return "border-[#e3beb7] bg-[#f6e7e3] text-[#9a463c]";
}

function formatDate(value: string | null, locale: string, noObservation: string) {
  if (!value) return noObservation;
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}

function formatMonth(value: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}

function credentialLabel(reading: IndicatorReading) {
  if (reading.providerShort === "BEA") return "BEA_API_KEY";
  if (reading.providerShort === "Census") return "CENSUS_API_KEY";
  return "FRED_API_KEY";
}

export function SourceStatusPanel() {
  const { intlLocale, t } = useI18n();
  const [payload, setPayload] = useState<IndicatorApiResponse | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  const pending = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    try {
      const response = await fetch("/api/indicators", {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(`Indicator API returned ${response.status}`);
      const data = await response.json() as IndicatorApiResponse;
      if (!controller.signal.aborted) {
        setPayload(data);
        setStatus("ready");
      }
    } catch {
      if (!controller.signal.aborted) setStatus("error");
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  }, []);

  useEffect(() => {
    const start = window.setTimeout(() => void refresh(), 0);
    return () => {
      window.clearTimeout(start);
      pending.current?.abort();
      pending.current = null;
    };
  }, [refresh]);

  useAutoRefresh(() => void refresh());

  function handleManualRefresh() {
    if (pending.current) return;
    setStatus("loading");
    void refresh();
  }

  return (
    <section className="mb-8" aria-labelledby="authoritative-snapshot-title">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="tm-mono mb-2 inline-flex items-center gap-2 text-[10.5px] font-medium uppercase tracking-[0.12em] text-[var(--tm-ink-muted)]">
            <span className="eyebrow-dot" aria-hidden="true" />
            {t("source.eyebrow")}
          </p>
          <h3 id="authoritative-snapshot-title" className="font-display text-2xl font-semibold tracking-[-0.03em] text-[var(--tm-ink)]">{t("source.title")}</h3>
        </div>
        <div className="flex items-center gap-2">
          {payload && (
            <span className="hidden text-[10px] text-[#6f7d78] sm:inline">
              {payload.summary.fresh} {t("common.fresh").toLowerCase()} · {payload.summary.stale} {t("common.stale").toLowerCase()} · {payload.summary.unavailable} {t("common.unavailable").toLowerCase()}
            </span>
          )}
          <Button
            variant="outline"
            size="sm"
            className="rounded-full border-border bg-card text-xs text-foreground hover:bg-accent hover:text-accent-foreground"
            onClick={handleManualRefresh}
            disabled={status === "loading"}
          >
            <RefreshCw className={cn("size-3.5", status === "loading" && "animate-spin")} />
            {t("common.refresh")}
          </Button>
        </div>
      </div>

      {status === "error" && (
        <Card className="border-[#e3beb7] bg-[#f6e7e3] shadow-none">
          <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
            <div className="flex gap-3 text-[#813d35]">
              <AlertTriangle className="mt-0.5 size-5 shrink-0" />
              <div>
                <p className="text-sm font-semibold">{t("source.error")}</p>
                <p className="mt-1 text-xs opacity-75">{t("source.errorHelp")}</p>
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={handleManualRefresh}>{t("common.tryAgain")}</Button>
          </CardContent>
        </Card>
      )}

      {status === "loading" && !payload && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }, (_, index) => (
            <Card key={index} className="border-[#d9ddd7] bg-[#fbfaf6] shadow-none">
              <CardContent className="grid min-h-36 place-items-center p-5 text-[#86918c]">
                <LoaderCircle className="size-5 animate-spin" aria-label={t("source.loading")} />
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {payload && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {payload.readings.map((reading) => (
            <Card key={reading.id} className="rounded-2xl border-[var(--tm-border)] bg-[var(--tm-surface)] shadow-none">
              <CardHeader className="space-y-0 pb-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="tm-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--tm-ink-muted)]">{reading.providerShort}</p>
                    <CardTitle className="mt-1.5 text-sm font-medium text-[var(--tm-ink)]">{reading.indicator}</CardTitle>
                  </div>
                  <Badge className={cn("tm-mono border text-[9px] shadow-none", freshnessClasses(reading))}>
                    {reading.errorCode === "configuration-required" ? t("source.keyRequired") : reading.freshness === "fresh" ? t("common.fresh") : reading.freshness === "stale" ? t("common.stale") : t("common.unavailable")}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                <p className={cn("tm-mono text-2xl font-semibold tracking-tight text-[var(--tm-ink)]", reading.freshness === "unavailable" && "text-base text-[var(--tm-danger)]")}>
                  {reading.displayValue}
                </p>
                <p className="mt-1.5 min-h-8 text-[11px] leading-4 text-[var(--tm-ink-secondary)]">
                  {reading.errorMessage ?? reading.transformation}
                </p>
                {reading.latestSourceObservationDate && (
                  <p className="mt-1 text-[11px] leading-4 text-[var(--tm-ink-secondary)]">
                    {t("source.missingAnnualComparison", { month: formatMonth(reading.latestSourceObservationDate, intlLocale) })}
                  </p>
                )}
                <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--tm-border)] pt-3 text-[10px] text-[var(--tm-ink-muted)]">
                  <span className="tm-mono flex items-center gap-1.5">
                    {reading.freshness === "fresh" ? <CheckCircle2 className="size-3 text-[var(--tm-positive)]" /> : reading.freshness === "stale" ? <Clock3 className="size-3 text-[var(--tm-warning)]" /> : <Server className="size-3 text-[var(--tm-danger)]" />}
                    {reading.lastKnown && <span>{t("common.lastKnown")}</span>}
                    {reading.errorCode === "configuration-required" ? credentialLabel(reading) : formatDate(reading.observationDate, intlLocale, t("common.noObservation"))}
                  </span>
                  <a
                    href={reading.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-[var(--tm-accent)] hover:underline"
                    aria-label={t("source.openFor", { indicator: reading.indicator })}
                  >
                    {t("common.source")} <ExternalLink className="size-3" />
                  </a>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <p className="mt-3 text-[10px] leading-4 text-[#74817b]">
        {t("source.footer")}
        {payload && (
          <span className="ml-1">
            {payload.cache.backend === "none"
              ? t("source.noCache")
              : t("source.cache", {
                  backend: payload.cache.backend === "kv" ? "Cloudflare KV" : "Redis",
                  hits: payload.cache.hits.length,
                  misses: payload.cache.misses.length,
                })}
          </span>
        )}
      </p>
      <p className="mt-1 text-[9px] leading-4 text-[#87928d]">
        {t("source.fredDisclaimer")}
      </p>
      <p className="mt-1 text-[9px] leading-4 text-[#87928d]">
        {t("source.nasdaqDisclaimer")}
      </p>
    </section>
  );
}
