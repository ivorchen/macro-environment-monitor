"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Copy, FileText, LoaderCircle, Sparkles } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { DailyMarketInsightResponse } from "@/lib/data/market-insight";
import { useI18n } from "@/lib/i18n";
import { buildStandaloneMacroPrompt } from "@/lib/standalone-macro-prompt";
import { cacheExpiresAt, useAutoRefresh } from "@/lib/use-auto-refresh";

type InsightStatus = "loading" | "ready" | "error";

function formatGeneratedAt(value: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/New_York",
    timeZoneName: "short",
  }).format(new Date(value));
}

function ReportList({ title, items }: { title: string; items: string[] }) {
  return (
    <section>
      <h4 className="tm-mono mb-3 text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--tm-ink-muted)]">
        {title}
      </h4>
      <ul className="space-y-2.5">
        {items.map((item) => (
          <li className="grid grid-cols-[8px_1fr] gap-3 text-sm leading-6 text-[var(--tm-ink-secondary)]" key={item}>
            <span className="mt-2 size-1.5 rounded-full bg-[var(--tm-positive)]" aria-hidden="true" />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function AiMarketInsightPanel() {
  const { intlLocale, locale, t } = useI18n();
  const [payload, setPayload] = useState<DailyMarketInsightResponse | null>(null);
  const [status, setStatus] = useState<InsightStatus>("loading");
  const [expanded, setExpanded] = useState(false);
  const [promptOpen, setPromptOpen] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [copied, setCopied] = useState(false);
  const [generateNotice, setGenerateNotice] = useState<string | null>(null);
  const copyResetTimerRef = useRef<number | null>(null);

  const promptText = useMemo(
    () => (promptOpen ? buildStandaloneMacroPrompt({ locale }) : ""),
    [promptOpen, locale],
  );

  useEffect(() => {
    return () => {
      if (copyResetTimerRef.current !== null) {
        window.clearTimeout(copyResetTimerRef.current);
      }
    };
  }, []);

  const load = useCallback(async (background = false) => {
    try {
      const response = await fetch("/api/market-insight", { cache: "no-store" });
      const body = await response.json() as DailyMarketInsightResponse | { error?: string };
      if (!response.ok) {
        throw new Error("error" in body && body.error ? body.error : `Market insight returned ${response.status}.`);
      }
      setPayload(body as DailyMarketInsightResponse);
      setStatus("ready");
      if (background) setGenerateNotice(null);
    } catch {
      if (!background) setStatus("error");
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(false); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  useAutoRefresh(() => void load(true), {
    expiresAt: payload?.cache.expiresAt ?? cacheExpiresAt(payload?.insight.generatedAt),
  });

  const handleGenerateWithGemini = async () => {
    if (generating) return;
    setGenerating(true);
    setGenerateNotice(null);
    try {
      const response = await fetch("/api/market-insight", {
        method: "POST",
        cache: "no-store",
      });
      const body = await response.json() as
        | DailyMarketInsightResponse
        | { error?: string; code?: string };

      if (!response.ok) {
        if ("code" in body && body.code === "configuration-required") {
          setGenerateNotice(t("ai.geminiKeyNeeded"));
        } else {
          setGenerateNotice(
            "error" in body && body.error
              ? body.error
              : `Gemini insight returned ${response.status}.`,
          );
        }
        return;
      }

      const nextPayload = body as DailyMarketInsightResponse;
      setPayload(nextPayload);
      setStatus("ready");
      if (nextPayload.cache.status === "hit" && nextPayload.cache.expiresAt) {
        setGenerateNotice(
          t("ai.cachedNotice", {
            value: formatGeneratedAt(nextPayload.cache.expiresAt, intlLocale),
          }),
        );
      } else {
        setGenerateNotice(null);
      }
    } catch {
      setGenerateNotice(t("ai.errorHelp"));
    } finally {
      setGenerating(false);
    }
  };

  const handleCopyPrompt = async () => {
    setGenerateNotice(null);
    const textToCopy = promptText || buildStandaloneMacroPrompt({ locale });

    try {
      let didCopy = false;

      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(textToCopy);
          didCopy = true;
        } catch {
          // Fall back to textarea copy below.
        }
      }

      if (!didCopy && typeof document !== "undefined") {
        const textarea = document.createElement("textarea");
        textarea.value = textToCopy;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        didCopy = document.execCommand("copy");
        document.body.removeChild(textarea);
      }

      if (!didCopy) {
        throw new Error("Clipboard copy unavailable.");
      }

      setCopied(true);
      if (copyResetTimerRef.current !== null) {
        window.clearTimeout(copyResetTimerRef.current);
      }
      copyResetTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copyResetTimerRef.current = null;
      }, 2200);
    } catch {
      setCopied(false);
      setGenerateNotice(t("ai.copyPromptError"));
    }
  };

  const insight = payload?.insight;
  const content = insight && locale !== "en" ? insight.translations?.[locale] ?? insight : insight;

  return (
    <Card className="ai-insight-card flex min-h-[260px] flex-col rounded-2xl border-[var(--tm-border)] bg-[var(--tm-surface)] shadow-none xl:min-h-0">
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0 pb-2 pt-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <Sparkles className="size-3.5 text-[var(--tm-accent)]" aria-hidden="true" />
            <p className="tm-mono text-[10px] font-medium uppercase tracking-[0.16em] text-[var(--tm-ink-muted)]">
              {t("ai.eyebrow")}
            </p>
          </div>
          <Badge
            variant="outline"
            className="tm-mono border-[var(--tm-border)] bg-[var(--tm-elevated)] text-[10px] tracking-[0.1em] text-[var(--tm-ink-secondary)]"
          >
            {insight?.model.startsWith("gemini") ? insight.model : t("ai.daily").toUpperCase()}
          </Badge>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="ctrl-pill"
            aria-controls="ai-market-insight-prompt"
            aria-expanded={promptOpen}
            onClick={() => setPromptOpen((current) => !current)}
            title={t("ai.copyPromptTitle")}
          >
            <FileText className="size-3 text-[var(--tm-ink-muted)]" aria-hidden="true" />
            <span>{promptOpen ? t("ai.hidePrompt") : t("ai.showPrompt")}</span>
            <ChevronDown
              className={`size-3 text-[var(--tm-ink-muted)] transition-transform ${promptOpen ? "rotate-180" : ""}`}
              aria-hidden="true"
            />
          </button>
          <button
            type="button"
            className="ctrl-pill"
            onClick={() => void handleGenerateWithGemini()}
            disabled={generating}
          >
            {generating ? (
              <LoaderCircle className="size-3 animate-spin text-[var(--tm-accent)]" aria-hidden="true" />
            ) : (
              <Sparkles className="size-3 text-[var(--tm-accent)]" aria-hidden="true" />
            )}
            <span>{generating ? t("ai.generating") : t("ai.generate")}</span>
          </button>
        </div>
      </CardHeader>

      <CardContent className="flex flex-1 flex-col pt-2 pb-5">
        {generateNotice && (
          <p
            role="status"
            className="mb-4 rounded-xl border border-[var(--tm-accent)]/30 bg-[var(--tm-accent-soft)] px-3.5 py-2.5 text-xs leading-5 text-[var(--tm-ink)]"
          >
            {generateNotice}
          </p>
        )}

        {promptOpen && (
          <section
            id="ai-market-insight-prompt"
            className="mb-5 rounded-xl border border-[var(--tm-border)] bg-[var(--tm-recessed)] p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-medium leading-5 text-[var(--tm-ink)] sm:text-sm">
                {t("ai.promptPanelTitle")}
              </p>
              <button
                type="button"
                className="ctrl-pill shrink-0"
                onClick={() => void handleCopyPrompt()}
              >
                {copied ? (
                  <Check className="size-3 text-[var(--tm-positive)]" aria-hidden="true" />
                ) : (
                  <Copy className="size-3 text-[var(--tm-ink-muted)]" aria-hidden="true" />
                )}
                <span>{copied ? t("ai.copiedPrompt") : t("ai.copyPrompt")}</span>
              </button>
            </div>
            <pre className="tm-mono mt-3 max-h-80 overflow-y-auto whitespace-pre-wrap break-words rounded-lg border border-[var(--tm-border)] bg-[var(--tm-surface)] p-3.5 text-[11.5px] leading-relaxed text-[var(--tm-ink-secondary)]">
              {promptText}
            </pre>
          </section>
        )}

        {status === "loading" && (
          <div className="flex flex-1 flex-col justify-between gap-6" aria-live="polite">
            <div>
              <LoaderCircle className="mb-4 size-5 animate-spin text-[var(--tm-accent)]" />
              <CardTitle className="font-display text-xl font-semibold leading-[1.2] tracking-[-0.028em] text-[var(--tm-ink)] sm:text-2xl">
                {t("ai.loading")}
              </CardTitle>
              <p className="mt-2.5 text-xs leading-5 text-[var(--tm-ink-muted)]">
                {t("ai.loadingHelp")}
              </p>
            </div>
          </div>
        )}

        {status === "error" && (
          <div className="flex flex-1 flex-col justify-between gap-6" role="status">
            <div>
              <CardTitle className="font-display text-xl font-semibold leading-[1.2] tracking-[-0.028em] text-[var(--tm-ink)] sm:text-2xl">
                {t("ai.unavailable")}
              </CardTitle>
              <p className="mt-2.5 text-xs leading-5 text-[var(--tm-danger)]">{t("ai.errorHelp")}</p>
            </div>
          </div>
        )}

        {status === "ready" && insight && content && (
          <>
            <div className="flex flex-1 flex-col justify-between gap-6">
              <div>
                <CardTitle className="font-display text-xl font-semibold leading-[1.24] tracking-[-0.025em] text-[var(--tm-ink)] sm:text-2xl">
                  {content.brief}
                </CardTitle>
                <p className="tm-mono mt-3 text-[11px] text-[var(--tm-ink-muted)]">
                  {t("ai.generated", { value: formatGeneratedAt(insight.generatedAt, intlLocale) })} ·{" "}
                  {payload.cache.status === "generated"
                    ? t("ai.generatedLive")
                    : payload.cache.status === "previous-day"
                      ? t("ai.previous")
                      : t("ai.cache", { backend: payload.cache.backend === "kv" ? "Cloudflare KV" : "Redis" })}
                  {payload.cache.expiresAt
                    ? ` · ${t("ai.nextRefresh", { value: formatGeneratedAt(payload.cache.expiresAt, intlLocale) })}`
                    : ""}
                </p>
              </div>
              <Button
                variant="ghost"
                className="w-full justify-between rounded-full border border-[var(--tm-border)] bg-[var(--tm-recessed)] px-4 text-xs font-medium text-[var(--tm-ink)] hover:border-[var(--tm-border-strong)] hover:bg-[var(--tm-elevated)]"
                aria-controls="ai-market-insight-details"
                aria-expanded={expanded}
                onClick={() => setExpanded((current) => !current)}
              >
                {expanded ? t("ai.hide") : t("ai.show")}
                <ChevronDown
                  className={`size-4 transition-transform ${expanded ? "rotate-180" : ""}`}
                  aria-hidden="true"
                />
              </Button>
            </div>

            {expanded && (
              <section
                id="ai-market-insight-details"
                className="mt-6 border-t border-[var(--tm-border)] pt-6 xl:mt-5 xl:pt-5"
              >
                <p className="tm-mono mb-3 inline-flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--tm-ink-muted)]">
                  <span className="eyebrow-dot" aria-hidden="true" />
                  {t("ai.details", { date: insight.reportDate })}
                </p>
                <h3 className="font-display text-xl font-semibold leading-tight tracking-[-0.028em] text-[var(--tm-ink)] sm:text-2xl">
                  {content.detailed.headline}
                </h3>
                <p className="pt-2 text-xs leading-5 text-[var(--tm-ink-secondary)]">
                  {t("ai.generatedHelp")}
                </p>

                <div className="mt-6 space-y-8">
                  <p className="text-[15px] leading-7 text-[var(--tm-ink-secondary)]">{content.detailed.overview}</p>
                  <div className="grid gap-8 border-t border-[var(--tm-border)] pt-7 md:grid-cols-2">
                    <ReportList title={t("ai.keySignals")} items={content.detailed.keySignals} />
                    <ReportList title={t("ai.risks")} items={content.detailed.risks} />
                  </div>
                  <div className="border-t border-[var(--tm-border)] pt-7">
                    <ReportList title={t("ai.watch")} items={content.detailed.watchNext} />
                  </div>
                  <p className="border-t border-[var(--tm-border)] pt-5 text-[10px] leading-4 text-[var(--tm-ink-muted)]">
                    {t("ai.disclaimer", { model: insight.model })}
                  </p>
                </div>
              </section>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
