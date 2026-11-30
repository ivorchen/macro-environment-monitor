"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarDays, ExternalLink, LoaderCircle } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { EconomicCalendarEvent, EconomicCalendarResponse } from "@/lib/data/economic-calendar";
import { useI18n, type MessageKey } from "@/lib/i18n";
import { cacheExpiresAt, useAutoRefresh } from "@/lib/use-auto-refresh";
import { cn } from "@/lib/utils";

function eventDateParts(date: string, locale: string) {
  const value = new Date(`${date}T12:00:00Z`);
  return {
    day: new Intl.DateTimeFormat(locale, { day: "2-digit", timeZone: "UTC" }).format(value),
    month: new Intl.DateTimeFormat(locale, { month: "short", timeZone: "UTC" }).format(value).toUpperCase(),
  };
}

function eventLabel(event: EconomicCalendarEvent, t: (key: MessageKey) => string) {
  return t(`calendar.event.${event.category}` as MessageKey) || event.name;
}

export function EconomicCalendarPanel() {
  const { intlLocale, t } = useI18n();
  const [payload, setPayload] = useState<EconomicCalendarResponse | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  const load = useCallback(async (background = false) => {
    try {
      const response = await fetch("/api/economic-calendar", { cache: "no-store" });
      if (!response.ok) throw new Error(`Economic calendar returned ${response.status}`);
      setPayload(await response.json() as EconomicCalendarResponse);
      setStatus("ready");
    } catch {
      if (!background) setStatus("error");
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
    <Card className="economic-calendar-card overflow-hidden border-border bg-card text-card-foreground shadow-none xl:col-span-2">
      <CardHeader className="gap-4 space-y-0 px-6 pb-5 pt-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="tm-mono mb-2 inline-flex items-center gap-2 text-[10.5px] font-medium uppercase tracking-[0.12em] text-[var(--tm-ink-muted)]">
            <span className="eyebrow-dot" aria-hidden="true" />
            {t("calendar.eyebrow")}
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <CardTitle className="font-display text-2xl font-semibold tracking-[-0.03em] text-[var(--tm-ink)]">{t("review.releases")}</CardTitle>
            {payload?.status === "ready" && <Badge variant="outline" className="tm-mono h-6 border-[var(--tm-accent)]/40 bg-[var(--tm-accent-soft)] px-2.5 text-[10px] font-medium text-[var(--tm-accent)]">{t("calendar.live")}</Badge>}
          </div>
          <CardDescription className="mt-2 text-xs leading-5 text-[var(--tm-ink-secondary)]">{t("calendar.description")}</CardDescription>
        </div>
      </CardHeader>

      {status === "loading" && !payload && (
        <CardContent className="grid min-h-28 place-items-center">
          <LoaderCircle className="size-5 animate-spin text-primary" aria-label={t("calendar.loading")} />
        </CardContent>
      )}

      {(status === "error" || payload?.status === "unavailable") && (
        <CardContent className="px-6 pb-6">
          <div className="flex items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive">
            <CalendarDays className="mt-0.5 size-4 shrink-0" />
            <div><p className="font-semibold">{t("calendar.unavailable")}</p><p className="mt-1 text-xs opacity-80">{payload?.errorMessage ?? t("calendar.unavailableHelp")}</p></div>
          </div>
        </CardContent>
      )}

      {status === "ready" && payload?.status === "ready" && (
        <CardContent className="px-6 pb-6">
          {payload.events.length === 0 ? (
            <div className="rounded-xl border border-border bg-secondary p-4 text-sm text-muted-foreground">{t("calendar.empty")}</div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {payload.events.map((event) => {
                const date = eventDateParts(event.date, intlLocale);
                return (
                  <a key={event.id} href={event.sourceUrl} target="_blank" rel="noreferrer" className="economic-calendar-event group grid min-h-[88px] grid-cols-[54px_minmax(0,1fr)_16px] items-center gap-4 rounded-xl border p-3.5 transition-colors">
                    <div className="tm-mono grid size-13 shrink-0 place-items-center rounded-lg border border-[var(--tm-border)] bg-[var(--tm-elevated)] text-[var(--tm-ink)]">
                      <span className="text-lg font-semibold leading-none">{date.day}</span>
                      <span className="text-[9px] font-medium tracking-[.14em] text-[var(--tm-ink-muted)]">{date.month}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="mb-1.5 text-sm font-medium leading-5 text-[var(--tm-ink)]">{eventLabel(event, t)}</p>
                      <Badge variant="outline" className={cn("h-5 px-2 text-[10px] font-medium", event.importance === "high" ? "economic-calendar-high" : "economic-calendar-medium")}>{t(`calendar.importance.${event.importance}` as MessageKey)}</Badge>
                    </div>
                    <ExternalLink className="size-4 shrink-0 text-[var(--tm-ink-muted)] transition-colors group-hover:text-[var(--tm-accent)]" aria-hidden="true" />
                  </a>
                );
              })}
            </div>
          )}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-border pt-4 text-[11px] leading-5 text-muted-foreground">
            <p>{t("calendar.footer", { start: payload.windowStart, end: payload.windowEnd })} · <a href={payload.sourceUrl} target="_blank" rel="noreferrer" className="font-medium text-primary hover:underline">{t("calendar.source")}</a></p>
            <p className="shrink-0">{t("common.updated", { value: new Intl.DateTimeFormat(intlLocale, { dateStyle: "medium", timeStyle: "short" }).format(new Date(payload.generatedAt)) })}</p>
          </div>
        </CardContent>
      )}
    </Card>
  );
}
