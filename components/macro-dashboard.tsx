"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  History,
  ShieldCheck,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { AiMarketInsightPanel } from "@/components/ai-market-insight-panel";
import { WeeklyDeltaPanel } from "@/components/weekly-delta-panel";
import { FlowBreadthPanel } from "@/components/flow-breadth-panel";
import { ReleaseRevisionPanel } from "@/components/release-revision-panel";
import { EconomicCalendarPanel } from "@/components/economic-calendar-panel";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { MarketSnapshotPanel } from "@/components/market-snapshot-panel";
import { NfciYtdChart } from "@/components/nfci-ytd-chart";
import { PrimeBookPanel } from "@/components/prime-book-panel";
import { WeeklyFundFlowsPanel } from "@/components/weekly-fund-flows-panel";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SourceStatusPanel } from "@/components/source-status-panel";
import { SenateTradesPanel } from "@/components/senate-trades-panel";
import { SectorViewPanel } from "@/components/sector-view-panel";
import { MarketNewsPanel } from "@/components/market-news-panel";
import { sourceForIndicator } from "@/lib/data/source-registry";
import {
  INITIAL_PILLARS,
  type Pillar,
  type Score,
} from "@/lib/macro";
import { applyRiskScoreToPillars, type RiskScoreResponse, type RiskZone } from "@/lib/risk-score";
import { cn } from "@/lib/utils";
import { useI18n, type MessageKey } from "@/lib/i18n";

function scoreTone(score: Score) {
  if (score > 0) return "positive";
  if (score < 0) return "negative";
  return "neutral";
}

function isoWeek(date: Date) {
  const utcDate = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = utcDate.getUTCDay() || 7;
  utcDate.setUTCDate(utcDate.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(utcDate.getUTCFullYear(), 0, 1));
  return Math.ceil((((utcDate.getTime() - yearStart.getTime()) / 86_400_000) + 1) / 7);
}

function greetingKey(date: Date | null): MessageKey {
  if (!date) return "overview.greetingEvening";
  const hour = date.getHours();
  if (hour < 12) return "overview.greetingMorning";
  if (hour < 18) return "overview.greetingAfternoon";
  return "overview.greetingEvening";
}

function scoreClasses(score: Score) {
  if (score > 0) return "border-[#a9c6b8] bg-[#e4efe8] text-[#155b43]";
  if (score < 0) return "border-[#e3beb7] bg-[#f6e7e3] text-[#9a463c]";
  return "border-[#dfcfaa] bg-[#f5ecd8] text-[#805c22]";
}

function zoneColorVar(zone: RiskScoreResponse["zone"]) {
  switch (zone) {
    case "euphoric":
      return "var(--tm-euphoric)";
    case "supportive":
      return "var(--tm-positive)";
    case "mixed":
      return "var(--tm-accent)";
    case "cautious":
      return "var(--tm-warning)";
    case "defensive":
      return "var(--tm-danger)";
    case "unavailable":
    default:
      return "var(--tm-ink-muted)";
  }
}

function zoneCopy(zone: RiskScoreResponse["zone"]): { label: MessageKey; posture: MessageKey } {
  const safeZone: RiskZone = zone === "unavailable" ? "mixed" : zone;
  return {
    label: `risk.zone.${safeZone}` as MessageKey,
    posture: `risk.posture.${safeZone}` as MessageKey,
  };
}

const REGIME_ZONES: ReadonlyArray<{
  id: RiskZone;
  range: string;
  color: string;
  labelKey: MessageKey;
}> = [
  { id: "euphoric", range: "81–100", color: "var(--tm-euphoric)", labelKey: "risk.zone.euphoric" },
  { id: "supportive", range: "61–80", color: "var(--tm-positive)", labelKey: "risk.zone.supportive" },
  { id: "mixed", range: "41–60", color: "var(--tm-accent)", labelKey: "risk.zone.mixed" },
  { id: "cautious", range: "21–40", color: "var(--tm-warning)", labelKey: "risk.zone.cautious" },
  { id: "defensive", range: "0–20", color: "var(--tm-danger)", labelKey: "risk.zone.defensive" },
];

function TrendIcon({ trend }: { trend: Pillar["trend"] }) {
  if (trend === "Improving") return <ArrowUpRight className="size-4 text-[#1d6c50]" aria-hidden="true" />;
  if (trend === "Deteriorating") return <ArrowDownRight className="size-4 text-[#ae5548]" aria-hidden="true" />;
  return <ArrowRight className="size-4 text-[#68766f]" aria-hidden="true" />;
}

export function MacroDashboard() {
  const { t, locale } = useI18n();
  const proxyNotes: Record<string, string> = locale === "en" ? {
    growth: "Alpha proxy: industrial production YoY; not total GDP.",
    earnings: "Alpha proxy: reported corporate profits YoY; not forward index EPS.",
    positioning: "Alpha proxy: VIX risk sentiment; not actual investor positions.",
  } : locale === "zh-CN" ? {
    growth: "Alpha 代理指标：工业生产同比，非整体 GDP。",
    earnings: "Alpha 代理指标：已公布企业利润同比，非指数预期每股盈利。",
    positioning: "Alpha 代理指标：VIX 风险情绪，非投资者实际仓位。",
  } : {
    growth: "Alpha 代理指標：工業生產年增率，非整體 GDP。",
    earnings: "Alpha 代理指標：已公布企業利潤年增率，非指數預期每股盈餘。",
    positioning: "Alpha 代理指標：VIX 風險情緒，非投資者實際部位。",
  };
  const [now, setNow] = useState<Date | null>(null);
  const [pillars, setPillars] = useState<Pillar[]>(() => INITIAL_PILLARS.map((pillar) => ({ ...pillar, score: 0, trend: "Stable" })));
  const [riskScore, setRiskScore] = useState<RiskScoreResponse | null>(null);
  const [riskStatus, setRiskStatus] = useState<"loading" | "ready" | "unavailable">("loading");
  const [activeTab, setActiveTab] = useState("overview");

  useEffect(() => {
    const timer = window.setTimeout(() => setNow(new Date()), 0);
    const interval = window.setInterval(() => setNow(new Date()), 60_000);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await fetch("/api/risk-score", { cache: "no-store" });
        if (!response.ok) throw new Error(`Risk score returned ${response.status}`);
        const payload = await response.json() as RiskScoreResponse;
        if (!active) return;
        setRiskScore(payload);
        setPillars(applyRiskScoreToPillars(INITIAL_PILLARS, payload.components));
        setRiskStatus(payload.score === null ? "unavailable" : "ready");
      } catch {
        if (active) setRiskStatus("unavailable");
      }
    };
    void load();
    const interval = window.setInterval(() => { if (document.visibilityState === "visible") void load(); }, 15 * 60 * 1_000);
    return () => { active = false; window.clearInterval(interval); };
  }, []);

  const hasRiskScore = riskStatus === "ready" && riskScore?.score !== null && riskScore?.score !== undefined;
  const total = hasRiskScore ? riskScore.score! : 50;
  const regimeCopy = useMemo(() => zoneCopy(riskScore?.zone ?? "unavailable"), [riskScore?.zone]);
  const regime = useMemo(() => ({ label: t(regimeCopy.label), posture: t(regimeCopy.posture) }), [regimeCopy, t]);
  const regimeColor = zoneColorVar(riskScore?.zone ?? "unavailable");
  const gaugeCircumference = 2 * Math.PI * 44;
  const gaugeProgress = hasRiskScore
    ? (Math.min(100, Math.max(0, riskScore.score!)) / 100) * gaugeCircumference
    : 0;
  const livePillarIds = useMemo(() => new Set(
    riskScore?.components.filter((component) => component.score !== null).map((component) => component.id) ?? [],
  ), [riskScore]);
  const isLivePillar = (id: string) => riskStatus === "ready" && livePillarIds.has(id as RiskScoreResponse["components"][number]["id"]);

  return (
    <TooltipProvider>
      <main className="macro-shell">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <header className="macro-topbar">
            <div className="macro-topbar-inner">
              <button
                type="button"
                onClick={() => setActiveTab("overview")}
                className="brand-pill"
                aria-label={t("nav.home")}
              >
                <span className="brand-mark" aria-hidden="true">MM</span>
                <span className="text-[13.5px] font-semibold tracking-[-0.015em] text-[var(--tm-ink)]">
                  {t("header.product")}
                </span>
                <span className="hidden text-[11px] tm-mono text-[var(--tm-border-strong)] sm:inline" aria-hidden="true">/</span>
                <span className="hidden text-[11px] tm-mono text-[var(--tm-ink-muted)] sm:inline">
                  {now ? `W${isoWeek(now)}` : "LIVE"}
                </span>
              </button>

              <TabsList className="nav-pills h-auto max-w-full bg-[var(--tm-mat)] p-[3px] shadow-none">
                <TabsTrigger
                  value="overview"
                  className="rounded-full border border-transparent px-3 py-1.5 text-[12.5px] font-medium text-[var(--tm-ink-secondary)] shadow-none transition-all hover:text-[var(--tm-ink)] data-[state=active]:border-[var(--tm-border-strong)] data-[state=active]:bg-[var(--tm-pill-active)] data-[state=active]:text-[var(--tm-ink)] data-[state=active]:shadow-xs"
                >
                  {t("nav.overview")}
                </TabsTrigger>
                <TabsTrigger
                  value="indicators"
                  className="rounded-full border border-transparent px-3 py-1.5 text-[12.5px] font-medium text-[var(--tm-ink-secondary)] shadow-none transition-all hover:text-[var(--tm-ink)] data-[state=active]:border-[var(--tm-border-strong)] data-[state=active]:bg-[var(--tm-pill-active)] data-[state=active]:text-[var(--tm-ink)] data-[state=active]:shadow-xs"
                >
                  {t("nav.indicators")}
                </TabsTrigger>
                <TabsTrigger
                  value="sectors"
                  className="rounded-full border border-transparent px-3 py-1.5 text-[12.5px] font-medium text-[var(--tm-ink-secondary)] shadow-none transition-all hover:text-[var(--tm-ink)] data-[state=active]:border-[var(--tm-border-strong)] data-[state=active]:bg-[var(--tm-pill-active)] data-[state=active]:text-[var(--tm-ink)] data-[state=active]:shadow-xs"
                >
                  {t("nav.sectors")}
                </TabsTrigger>
                <TabsTrigger
                  value="senate"
                  className="rounded-full border border-transparent px-3 py-1.5 text-[12.5px] font-medium text-[var(--tm-ink-secondary)] shadow-none transition-all hover:text-[var(--tm-ink)] data-[state=active]:border-[var(--tm-border-strong)] data-[state=active]:bg-[var(--tm-pill-active)] data-[state=active]:text-[var(--tm-ink)] data-[state=active]:shadow-xs"
                >
                  {t("nav.senate")}
                </TabsTrigger>
              </TabsList>

              <div className="flex max-w-full flex-wrap items-center gap-1.5">
                <Link
                  href="/time-machine"
                  aria-label={t("nav.timeMachine")}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--tm-accent)]/35 bg-[var(--tm-accent-soft)] px-3 text-[11.5px] font-medium text-[var(--tm-accent)] transition-all hover:border-[var(--tm-accent)] active:scale-[0.96]"
                >
                  <History className="size-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">{t("nav.timeMachine")}</span>
                </Link>
                <ThemeSwitcher />
                <LanguageSwitcher />
              </div>
            </div>
          </header>

          <div className="macro-workspace">
            <TabsContent value="overview" className="m-0 focus-visible:outline-none">
              <section className="relative overflow-hidden border-b border-dashed border-[var(--tm-dashed)] px-5 py-8 sm:px-8 lg:px-12 lg:py-10">
                <div className="hero-dot-backdrop" aria-hidden="true" />

                <div className="relative mb-7 flex flex-wrap items-center justify-between gap-3">
                  <span className="live-chip">
                    <span className="live-dot" aria-hidden="true" />
                    <span>{t("header.automatic")} · {t("header.regime")}</span>
                  </span>
                  <span className="tm-mono text-[11.5px] text-[var(--tm-ink-muted)]">
                    {now ? t("overview.week", { week: isoWeek(now) }) : "—"} · macro-risk-v2-alpha
                  </span>
                </div>

                <div className="relative mb-8 flex flex-wrap items-end justify-between gap-4">
                  <div className="max-w-3xl">
                    <p className="tm-mono mb-2.5 inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--tm-ink-muted)]">
                      <span className="eyebrow-dot" aria-hidden="true" />
                      {t("overview.currentRegime")}
                    </p>
                    <h2 className="font-display text-3xl font-semibold leading-[1.04] tracking-[-0.036em] text-[var(--tm-ink)] sm:text-5xl">
                      {t(greetingKey(now))}
                    </h2>
                  </div>
                  <p className="max-w-md text-[14px] leading-relaxed text-[var(--tm-ink-secondary)]">
                    {t("overview.guidance")}
                  </p>
                </div>

                {/* Concentric Gallery-Mat Regime Hero Stage */}
                <section className="regime-card relative rounded-[24px] border border-[var(--tm-border)] bg-[var(--tm-mat)] p-5 sm:p-6">
                  <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr] lg:items-center">
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="tm-mono inline-flex items-center gap-1.5 rounded-full border border-[var(--tm-border)] bg-[var(--tm-surface)] px-2.5 py-0.5 text-[11px] text-[var(--tm-ink-secondary)]">
                          <span
                            className="size-1.5 rounded-full"
                            style={{ backgroundColor: regimeColor }}
                          />
                          {t("overview.workingView")}
                        </span>
                        <span className="tm-mono text-[11px] text-[var(--tm-ink-muted)]">
                          {riskStatus === "ready" && riskScore
                            ? t("risk.coverage", {
                                coverage: riskScore.coverage,
                                version: riskScore.methodologyVersion,
                              })
                            : t(riskStatus === "loading" ? "risk.loading" : "risk.unavailableHelp")}
                        </span>
                      </div>

                      <h3 className="font-display text-2xl font-semibold leading-[1.12] tracking-[-0.03em] text-[var(--tm-ink)] sm:text-3xl">
                        {riskStatus === "ready"
                          ? regime.posture
                          : t(riskStatus === "loading" ? "risk.loading" : "risk.unavailableHelp")}
                      </h3>

                      <div className="pt-2">
                        <div className="tm-mono grid grid-cols-[auto_1fr_auto] items-center gap-3 text-[10.5px] font-medium uppercase tracking-[0.12em] text-[var(--tm-ink-muted)]">
                          <span>{t("overview.hostile")}</span>
                          <div className="relative h-1.5 rounded-full bg-[var(--tm-surface)] ring-1 ring-[var(--tm-border)]">
                            <span
                              className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--tm-surface)] transition-all duration-500"
                              style={{
                                left: `${total}%`,
                                backgroundColor: regimeColor,
                              }}
                            />
                          </div>
                          <span>{t("overview.supportive")}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col gap-5 rounded-2xl border border-[var(--tm-border)] bg-[var(--tm-surface)] p-5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center justify-center gap-4 sm:flex-1">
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
                              stroke={regimeColor}
                              strokeWidth="6"
                              strokeLinecap="round"
                              strokeDasharray={`${gaugeProgress.toFixed(1)} ${gaugeCircumference.toFixed(1)}`}
                              className="transition-[stroke-dasharray] duration-500"
                            />
                          </svg>
                          <span
                            className="tm-mono absolute text-3xl font-semibold tracking-tight"
                            style={{ color: regimeColor }}
                          >
                            {hasRiskScore ? riskScore.score : "—"}
                          </span>
                        </div>

                        <div className="shrink-0">
                          <span
                            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium"
                            style={{
                              borderColor: regimeColor,
                              color: regimeColor,
                            }}
                          >
                            <span
                              className="size-1.5 rounded-full"
                              style={{ backgroundColor: regimeColor }}
                            />
                            {riskStatus === "ready"
                              ? regime.label
                              : t(riskStatus === "loading" ? "common.loading" : "risk.unavailable")}
                          </span>
                          <p className="tm-mono mt-1.5 text-[11px] text-[var(--tm-ink-muted)]">
                            {hasRiskScore ? `${riskScore.score} / 100` : "— / 100"}
                          </p>
                        </div>
                      </div>

                      <div className="min-w-[186px] space-y-1 border-t border-dashed border-[var(--tm-border)] pt-4 sm:border-l sm:border-t-0 sm:pl-5 sm:pt-0">
                        {REGIME_ZONES.map((zone) => {
                          const isActive = hasRiskScore && riskScore?.zone === zone.id;
                          return (
                            <div
                              key={zone.id}
                              className={cn(
                                "flex items-center justify-between gap-4 text-[11px] transition-colors",
                                isActive
                                  ? "rounded-lg bg-[var(--tm-mat)] px-2 py-1 font-medium text-[var(--tm-ink)] ring-1 ring-[var(--tm-border)]"
                                  : "px-2 py-0.5 text-[var(--tm-ink-muted)]",
                              )}
                            >
                              <span className="flex items-center gap-2 whitespace-nowrap">
                                <span
                                  className="size-1.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: zone.color }}
                                />
                                <span>{t(zone.labelKey)}</span>
                              </span>
                              <span className="tm-mono whitespace-nowrap text-[10.5px] tabular-nums">
                                {zone.range}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </section>

                {riskScore && (
                  <div className="mt-5 grid gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9">
                    {riskScore.components.map((component) => {
                      const cScore = component.score;
                      const barColor =
                        cScore === null
                          ? "var(--tm-border)"
                          : cScore >= 60
                            ? "var(--tm-positive)"
                            : cScore <= 40
                              ? "var(--tm-danger)"
                              : "var(--tm-accent)";
                      return (
                        <div
                          className="rounded-2xl border border-[var(--tm-border)] bg-[var(--tm-surface)] p-3.5 transition-colors hover:border-[var(--tm-border-strong)]"
                          key={component.id}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="tm-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--tm-ink-muted)]">
                              {t(`pillar.${component.id}` as MessageKey)}
                            </p>
                            <span className="tm-mono text-base font-semibold text-[var(--tm-ink)]">
                              {cScore ?? "—"}
                            </span>
                          </div>
                          <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-[var(--tm-mat)]">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{
                                width: `${cScore ?? 0}%`,
                                backgroundColor: barColor,
                              }}
                            />
                          </div>
                          <p className="tm-mono mt-2 text-[10px] text-[var(--tm-ink-muted)]">
                            {component.inputsUsed}/{component.inputsExpected} {t("risk.inputs")}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <div className="px-5 py-8 sm:px-8 lg:px-12">
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(310px,.7fr)]">
                  <div className="xl:col-span-2">
                    <AiMarketInsightPanel />
                  </div>

                  <EconomicCalendarPanel />
                  <div className="xl:col-span-2">
                    <ReleaseRevisionPanel />
                  </div>

                  <Card className="rounded-2xl border-[var(--tm-border)] bg-[var(--tm-surface)] shadow-none">
                    <CardHeader className="flex-row items-end justify-between space-y-0">
                      <div>
                        <p className="tm-mono mb-2 inline-flex items-center gap-2 text-[10.5px] font-medium uppercase tracking-[0.1em] text-[var(--tm-ink-muted)]">
                          <span className="eyebrow-dot" aria-hidden="true" />
                          {riskStatus === "ready" ? t("overview.pillars", { count: livePillarIds.size }) : t("common.loading")}
                        </p>
                        <CardTitle className="font-display text-2xl font-semibold tracking-[-0.03em] text-[var(--tm-ink)]">{t("overview.scorecard")}</CardTitle>
                      </div>
                      <Button variant="ghost" size="sm" className="text-xs font-medium text-[var(--tm-accent)]" onClick={() => setActiveTab("indicators")}>
                        {t("overview.allIndicators")} <ChevronRight className="size-4" />
                      </Button>
                    </CardHeader>
                    <CardContent>
                      <div className="divide-y divide-[var(--tm-border)] border-t border-[var(--tm-border)]">
                        {pillars.map((pillar) => (
                          <div className="grid min-h-[60px] grid-cols-[10px_minmax(0,1fr)_minmax(0,1fr)] items-center gap-3 py-2 sm:grid-cols-[10px_minmax(120px,1fr)_176px_112px]" key={pillar.id}>
                            <span
                              className="size-2 rounded-full"
                              style={{
                                backgroundColor:
                                  scoreTone(pillar.score) === "positive"
                                    ? "var(--tm-positive)"
                                    : scoreTone(pillar.score) === "negative"
                                      ? "var(--tm-danger)"
                                      : "var(--tm-warning)",
                              }}
                            />
                            <div>
                              <p className="mb-0 text-sm font-medium text-[var(--tm-ink)]">{t(`pillar.${pillar.id}` as MessageKey)}</p>
                              {proxyNotes[pillar.id] ? <p className="mb-0 mt-0.5 text-[11px] text-[var(--tm-ink-muted)]">{proxyNotes[pillar.id]}</p> : isLivePillar(pillar.id) && <p className="mb-0 mt-0.5 hidden text-[11px] text-[var(--tm-ink-muted)] md:block">{pillar.change}</p>}
                            </div>
                            <Badge
                              variant="outline"
                              className={cn(
                                "tm-mono min-h-8 h-auto w-full justify-center rounded-full px-3 py-1 text-center text-[11px] font-medium leading-tight whitespace-normal shadow-none sm:whitespace-nowrap",
                                scoreClasses(pillar.score),
                              )}
                              aria-label={`${t(`pillar.${pillar.id}` as MessageKey)}: ${isLivePillar(pillar.id) ? t(pillar.score === 2 ? "score.strongPositive" : pillar.score === 1 ? "score.positive" : pillar.score === 0 ? "score.neutral" : pillar.score === -1 ? "score.negative" : "score.strongNegative") : t("common.unavailable")}`}
                            >
                              {isLivePillar(pillar.id) ? t(pillar.score === 2 ? "score.strongPositive" : pillar.score === 1 ? "score.positive" : pillar.score === 0 ? "score.neutral" : pillar.score === -1 ? "score.negative" : "score.strongNegative") : t("common.unavailable")}
                            </Badge>
                            <div className="hidden items-center justify-end gap-2 text-[11px] text-[var(--tm-ink-muted)] sm:flex">
                              {isLivePillar(pillar.id) ? <>{t(`trend.${pillar.trend}` as MessageKey)}<TrendIcon trend={pillar.trend} /></> : t("common.unavailable")}
                            </div>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>

                  <WeeklyDeltaPanel
                    pillars={pillars}
                    riskScore={riskScore}
                    riskStatus={riskStatus}
                    weekLabel={now ? `W${isoWeek(now)}` : "—"}
                  />
                </div>

                <div className="mt-5 space-y-5">
                  <NfciYtdChart />
                  <PrimeBookPanel />
                  <WeeklyFundFlowsPanel />
                  <FlowBreadthPanel />
                  <MarketSnapshotPanel />
                  <MarketNewsPanel />
                </div>
              </div>
            </TabsContent>

            <TabsContent value="sectors" className="m-0 focus-visible:outline-none">
              <div className="px-5 py-8 sm:px-8 lg:px-12">
                <SectorViewPanel />
              </div>
            </TabsContent>

            <TabsContent value="indicators" className="m-0 focus-visible:outline-none">
              <div className="px-5 py-8 sm:px-8 lg:px-12">
                <div className="mb-8 grid gap-5 lg:grid-cols-[1fr_390px] lg:items-end">
                  <div>
                    <p className="tm-mono mb-2 inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--tm-ink-muted)]">
                      <span className="eyebrow-dot" aria-hidden="true" />
                      {t("indicators.eyebrow")}
                    </p>
                    <h2 className="font-display text-3xl font-semibold tracking-[-0.032em] text-[var(--tm-ink)] sm:text-4xl">{t("indicators.title")}</h2>
                    <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-[var(--tm-ink-secondary)]">{t("indicators.description")}</p>
                  </div>
                  <Card className="rounded-2xl border-[var(--tm-border)] bg-[var(--tm-mat)] shadow-none">
                    <CardContent className="flex gap-3 p-4 text-xs leading-5 text-[var(--tm-ink-secondary)]"><ShieldCheck className="mt-0.5 size-5 shrink-0 text-[var(--tm-positive)]" /><p className="mb-0"><strong className="font-semibold text-[var(--tm-ink)]">{t("indicators.discipline")}</strong> {t("indicators.disciplineText")}</p></CardContent>
                  </Card>
                </div>
                <SourceStatusPanel />
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {pillars.map((pillar, index) => (
                    <Card key={pillar.id} className="group rounded-2xl border-[var(--tm-border)] bg-[var(--tm-surface)] shadow-none transition-colors hover:border-[var(--tm-border-strong)]">
                      <CardHeader>
                        <div className="flex items-center justify-between">
                          <span className="tm-mono text-[11px] font-medium text-[var(--tm-ink-muted)]">{String(index + 1).padStart(2, "0")}</span>
                          <div className="flex gap-1.5"><Badge variant="outline" className="tm-mono border-[var(--tm-border)] text-[10px] text-[var(--tm-ink-secondary)]">{t(`priority.${pillar.priority}` as MessageKey)}</Badge><Badge className={cn("tm-mono border text-[10px] shadow-none", scoreClasses(pillar.score))}>{isLivePillar(pillar.id) ? `${pillar.score > 0 ? "+" : ""}${pillar.score}` : "—"}</Badge></div>
                        </div>
                        <CardTitle className="font-display text-xl font-semibold tracking-[-0.025em] text-[var(--tm-ink)]">{t(`pillar.${pillar.id}` as MessageKey)}</CardTitle>
                        <CardDescription className="min-h-10 text-xs leading-5 text-[var(--tm-ink-secondary)]">{pillar.question}</CardDescription>
                      </CardHeader>
                      <CardContent>
                        <div className="flex flex-wrap gap-2">
                          {pillar.indicators.map((indicator) => {
                            const source = sourceForIndicator(pillar.id, indicator);
                            return (
                              <span key={indicator} className="inline-flex items-center gap-1.5 rounded-full border border-[var(--tm-border)] bg-[var(--tm-mat)] px-2.5 py-1 text-[10.5px] text-[var(--tm-ink-secondary)]">
                                {indicator}
                                {source && <i className="tm-mono text-[8.5px] not-italic tracking-[0.06em] text-[var(--tm-ink-muted)]">{source.providerShort.toUpperCase()}</i>}
                              </span>
                            );
                          })}
                        </div>
                        <Separator className="my-5 bg-[var(--tm-border)]" />
                        <div className="flex items-center justify-between text-[11px] text-[var(--tm-ink-muted)]"><span>{t("indicators.currentTrend")}</span><span className="flex items-center gap-1.5 font-medium text-[var(--tm-ink)]">{isLivePillar(pillar.id) ? <>{t(`trend.${pillar.trend}` as MessageKey)}<TrendIcon trend={pillar.trend} /></> : t("common.unavailable")}</span></div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </div>
            </TabsContent>

            <TabsContent value="senate" className="m-0 focus-visible:outline-none">
              <div className="px-5 py-8 sm:px-8 lg:px-12">
                <SenateTradesPanel />
              </div>
            </TabsContent>
          </div>
        </Tabs>
      </main>
    </TooltipProvider>
  );
}
