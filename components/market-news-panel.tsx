"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowUpRight, LoaderCircle, Newspaper, Sparkles } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { MarketNewsResponse } from "@/lib/data/market-news";
import { useI18n } from "@/lib/i18n";
import { cacheExpiresAt, useAutoRefresh } from "@/lib/use-auto-refresh";
import { cn } from "@/lib/utils";

export function MarketNewsPanel() {
  const { intlLocale, locale, t } = useI18n();
  const [payload, setPayload] = useState<MarketNewsResponse | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");

  const load = useCallback(async (background = false) => {
    try {
      const response = await fetch("/api/market-news", { cache: "no-store" });
      if (!response.ok) {
        let message: string | null = null;
        try {
          const body = (await response.json()) as { error?: unknown };
          if (typeof body.error === "string" && body.error.trim()) {
            message = body.error.trim();
          }
        } catch {
          // Ignore non-JSON error payloads.
        }
        if (!background) {
          setErrorDetail(message);
          setStatus("error");
        }
        return;
      }
      const nextPayload = (await response.json()) as MarketNewsResponse;
      setPayload(nextPayload);
      setErrorDetail(null);
      setStatus("ready");
    } catch {
      if (!background) {
        setErrorDetail(null);
        setStatus("error");
      }
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(false); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const feed = payload?.feed ?? null;
  const expiresAt = payload?.cache.expiresAt ?? cacheExpiresAt(feed?.generatedAt);

  useAutoRefresh(() => void load(true), { expiresAt });

  const sortedItems = useMemo(() => {
    if (!feed) return [];
    return [...feed.items].sort(
      (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt),
    );
  }, [feed]);

  const categories = useMemo(() => {
    const map = new Map<string, { label: string; count: number }>();
    for (const item of sortedItems) {
      const localized = locale === "en" ? item : item.translations[locale];
      const existing = map.get(item.category);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(item.category, { label: localized.category, count: 1 });
      }
    }
    return [...map.entries()].map(([key, meta]) => ({
      key,
      label: meta.label,
      count: meta.count,
    }));
  }, [locale, sortedItems]);

  const activeCategory =
    selectedCategory !== "ALL" && categories.some((cat) => cat.key === selectedCategory)
      ? selectedCategory
      : "ALL";

  const visibleItems = useMemo(() => {
    if (activeCategory === "ALL") return sortedItems;
    return sortedItems.filter((item) => item.category === activeCategory);
  }, [activeCategory, sortedItems]);

  const formatDate = (value: string) =>
    new Intl.DateTimeFormat(intlLocale, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZone: "America/New_York",
    }).format(new Date(value));

  return (
    <section className="mt-4" aria-labelledby="market-news-heading">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="tm-mono mb-2 inline-flex items-center gap-2 text-[10.5px] font-medium uppercase tracking-[0.12em] text-[var(--tm-ink-muted)]">
            <span className="eyebrow-dot" aria-hidden="true" />
            {t("marketNews.eyebrow")}
          </p>
          <h3
            id="market-news-heading"
            className="font-display text-2xl font-semibold tracking-[-0.03em] text-[var(--tm-ink)] sm:text-3xl"
          >
            {t("marketNews.title")}
          </h3>
          <p className="mt-2 max-w-2xl text-xs leading-5 text-[var(--tm-ink-secondary)]">
            {t("marketNews.description")}
          </p>
        </div>

        {feed && (
          <div className="flex flex-wrap items-center gap-2">
            {feed.model && (
              <Badge
                variant="outline"
                className="tm-mono inline-flex items-center gap-1 rounded-full border-[var(--tm-border)] bg-[var(--tm-elevated)] px-2.5 text-[10px] text-[var(--tm-ink-secondary)]"
              >
                <Sparkles className="size-3 text-[var(--tm-accent)]" aria-hidden="true" />
                {feed.model}
              </Badge>
            )}
            <Badge
              variant="outline"
              className="tm-mono rounded-full border-[var(--tm-border)] bg-[var(--tm-elevated)] px-2.5 text-[10px] text-[var(--tm-ink-secondary)]"
            >
              {t("marketNews.updated", { value: formatDate(feed.generatedAt) })}
              {expiresAt
                ? ` · ${t("marketNews.nextRefresh", { value: formatDate(expiresAt) })}`
                : ""}
            </Badge>
          </div>
        )}
      </div>

      {feed && categories.length > 1 && (
        <div
          className="mb-4 flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label={t("marketNews.title")}
        >
          <button
            type="button"
            onClick={() => setSelectedCategory("ALL")}
            className={cn(
              "tm-mono inline-flex h-7 items-center gap-1.5 rounded-full border px-3 text-[11px] font-medium transition-colors",
              activeCategory === "ALL"
                ? "border-[var(--tm-accent)]/50 bg-[var(--tm-accent-soft)] text-[var(--tm-ink)]"
                : "border-[var(--tm-border)] bg-[var(--tm-elevated)] text-[var(--tm-ink-muted)] hover:border-[var(--tm-border-strong)] hover:text-[var(--tm-ink)]",
            )}
          >
            <span>{t("marketNews.allCategories")}</span>
            <span className="text-[10px] opacity-70">{sortedItems.length}</span>
          </button>
          {categories.map((cat) => (
            <button
              key={cat.key}
              type="button"
              onClick={() => setSelectedCategory(cat.key)}
              className={cn(
                "tm-mono inline-flex h-7 items-center gap-1.5 rounded-full border px-3 text-[11px] font-medium transition-colors",
                activeCategory === cat.key
                  ? "border-[var(--tm-accent)]/50 bg-[var(--tm-accent-soft)] text-[var(--tm-ink)]"
                  : "border-[var(--tm-border)] bg-[var(--tm-elevated)] text-[var(--tm-ink-muted)] hover:border-[var(--tm-border-strong)] hover:text-[var(--tm-ink)]",
              )}
            >
              <span>{cat.label}</span>
              <span className="text-[10px] opacity-70">{cat.count}</span>
            </button>
          ))}
        </div>
      )}

      {!feed ? (
        <Card className="rounded-2xl border-[var(--tm-border)] bg-[var(--tm-surface)] shadow-none">
          <CardContent className="flex items-center gap-3 py-6 text-xs text-[var(--tm-ink-muted)]">
            {status === "error" ? (
              <Newspaper className="size-4 text-[var(--tm-warning)]" aria-hidden="true" />
            ) : (
              <LoaderCircle className="size-4 animate-spin text-[var(--tm-accent)]" aria-hidden="true" />
            )}
            <span>
              {status === "error" ? (errorDetail ?? t("marketNews.unavailable")) : t("marketNews.loading")}
            </span>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {visibleItems.map((item) => {
            const content = locale === "en" ? item : item.translations[locale];
            return (
              <Card
                key={item.id}
                className="group flex flex-col rounded-2xl border-[var(--tm-border)] bg-[var(--tm-surface)] shadow-none transition hover:-translate-y-0.5 hover:border-[var(--tm-border-strong)]"
              >
                <CardHeader className="space-y-2.5 pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <Badge
                      variant="outline"
                      className="tm-mono rounded-full border-[var(--tm-accent)]/35 bg-[var(--tm-accent-soft)] px-2.5 text-[10px] font-medium text-[var(--tm-accent)]"
                    >
                      {content.category}
                    </Badge>
                    <span className="tm-mono text-[10px] text-[var(--tm-ink-muted)]">
                      {formatDate(item.publishedAt)}
                    </span>
                  </div>
                  <CardTitle className="font-sans text-sm font-semibold leading-5 text-[var(--tm-ink)]">
                    {content.headline}
                  </CardTitle>
                  <p className="tm-mono text-[10.5px] font-medium text-[var(--tm-positive)]">
                    {item.source}
                  </p>
                </CardHeader>
                <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-1">
                  <p className="text-xs leading-5 text-[var(--tm-ink-secondary)]">
                    {content.summary}
                  </p>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--tm-accent)] hover:underline"
                  >
                    {t("marketNews.open")}
                    <ArrowUpRight className="size-3" aria-hidden="true" />
                  </a>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}
