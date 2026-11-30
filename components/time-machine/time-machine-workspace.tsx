"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowLeft,
  Check,
  History,
  ImageDown,
  LoaderCircle,
  Share2,
  SlidersHorizontal,
} from "lucide-react";

import { LanguageSwitcher } from "@/components/language-switcher";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { NfciYtdResponse } from "@/lib/data/nfci";
import type { IndicatorApiResponse } from "@/lib/data/types";
import { useI18n } from "@/lib/i18n";
import { findHistoricalAnalogs } from "@/lib/time-machine/analog-matcher";
import {
  TIME_MACHINE_INPUT_KEYS,
  type SnapshotInputs,
  type TimeMachineHistoryApiResponse,
} from "@/lib/time-machine/types";
import {
  decodeTimeMachineState,
  encodeTimeMachineState,
  type BaselineSourceMode,
  type TimeMachineViewTab,
} from "@/lib/time-machine/url-state";
import {
  SHOCK_PRESETS,
  evaluateWhatIf,
  type ShockPresetId,
  type WhatIfControlKey,
  type WhatIfOverrides,
} from "@/lib/time-machine/what-if";
import { AnalogCards } from "./analog-cards";
import { CrisisScrubberChart } from "./crisis-scrubber-chart";
import { PlayheadInspector } from "./playhead-inspector";
import { RegimeCardExporter } from "./regime-card-exporter";
import { WhatIfSliders } from "./what-if-sliders";

import { selectWhatIfBaseline } from "@/lib/time-machine/what-if-baseline";

function buildLiveSnapshotInputs(
  indicators: IndicatorApiResponse | null,
  nfci: NfciYtdResponse | null,
): SnapshotInputs | null {
  if (!indicators?.readings?.length) return null;
  const byId = new Map(indicators.readings.map((r) => [r.id, r]));
  const hasAny = TIME_MACHINE_INPUT_KEYS.some((k) => {
    const r = byId.get(k);
    return r && r.value !== null && r.freshness !== "unavailable";
  });
  if (!hasAny) return null;

  const result = {} as SnapshotInputs;
  for (const key of TIME_MACHINE_INPUT_KEYS) {
    if (key === "nfci-level") {
      const val =
        nfci?.freshness !== "unavailable" && nfci?.statistics
          ? nfci.statistics.latest.value
          : null;
      result[key] = {
        value: val,
        observationDate: nfci?.observationDate ?? null,
        effectiveAvailableDate: nfci?.observationDate ?? null,
        lagAdjusted: true,
        seriesId: "NFCI",
      };
      continue;
    }
    if (key === "nfci-four-week-change") {
      const val =
        nfci?.freshness !== "unavailable" && nfci?.statistics
          ? nfci.statistics.fourWeekChange
          : null;
      result[key] = {
        value: val,
        observationDate: nfci?.observationDate ?? null,
        effectiveAvailableDate: nfci?.observationDate ?? null,
        lagAdjusted: true,
        seriesId: "NFCI",
      };
      continue;
    }

    const r = byId.get(key);
    const usable = r && r.value !== null && r.freshness !== "unavailable";
    result[key] = {
      value: usable ? r.value : null,
      observationDate: usable ? r.observationDate : null,
      effectiveAvailableDate: usable ? r.observationDate : null,
      lagAdjusted: false,
      seriesId: r?.seriesId ?? key,
    };
  }
  return result;
}

export function TimeMachineWorkspace() {
  const { t } = useI18n();
  const searchParams = useSearchParams();
  const [initialUrlState] = useState(() => decodeTimeMachineState(searchParams.toString()));

  const [payload, setPayload] = useState<TimeMachineHistoryApiResponse | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [liveBaseline, setLiveBaseline] = useState<{ inputs: SnapshotInputs; date: string } | null>(null);

  const [activeTab, setActiveTab] = useState<TimeMachineViewTab>(initialUrlState.view);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [baselineMode, setBaselineMode] = useState<BaselineSourceMode>(
    initialUrlState.baseline,
  );
  const [activePreset, setActivePreset] = useState<ShockPresetId | undefined>(
    initialUrlState.preset,
  );
  const [overrides, setOverrides] = useState<WhatIfOverrides>(initialUrlState.overrides);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    fetch("/api/time-machine/history")
      .then(async (resp) => {
        if (!resp.ok) throw new Error(`History API returned ${resp.status}`);
        return (await resp.json()) as TimeMachineHistoryApiResponse;
      })
      .then((data) => {
        if (!active) return;
        setPayload(data);
        const snapshots = data.dataset.snapshots;
        if (snapshots.length > 0) {
          if (initialUrlState.week) {
            const found = snapshots.findIndex((s) => s.weekEndDate >= initialUrlState.week!);
            setSelectedIndex(found >= 0 ? found : snapshots.length - 1);
          } else {
            setSelectedIndex(snapshots.length - 1);
          }
        }
        setStatus("ready");
      })
      .catch(() => {
        if (active) setStatus("error");
      });

    return () => {
      active = false;
    };
  }, [initialUrlState.week]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/indicators", { cache: "no-store" })
        .then((r) => (r.ok ? (r.json() as Promise<IndicatorApiResponse>) : null))
        .catch(() => null),
      fetch("/api/financial-conditions/nfci", { cache: "no-store" })
        .then((r) => (r.ok ? (r.json() as Promise<NfciYtdResponse>) : null))
        .catch(() => null),
    ]).then(([ind, nfci]) => {
      if (!active) return;
      const inputs = buildLiveSnapshotInputs(ind, nfci);
      if (inputs && ind) setLiveBaseline({ inputs, date: ind.generatedAt.slice(0, 10) });
    });
    return () => {
      active = false;
    };
  }, []);

  const snapshots = useMemo(() => payload?.dataset.snapshots ?? [], [payload]);
  const selectedSnapshot = snapshots[selectedIndex] ?? snapshots.at(-1) ?? null;

  const encodedState = encodeTimeMachineState({
    view: activeTab,
    week: selectedSnapshot?.weekEndDate,
    baseline: baselineMode,
    preset: activePreset,
    overrides,
  });
  const sharePath = encodedState ? `/time-machine?${encodedState}` : "/time-machine";

  useEffect(() => {
    if (status !== "ready" || !selectedSnapshot) return;

    // Replay and scrubbing can change weeks faster than WebKit allows history writes.
    const timer = window.setTimeout(() => {
      const currentPath = `${window.location.pathname}${window.location.search}`;
      if (currentPath !== sharePath) {
        window.history.replaceState(null, "", sharePath);
      }
    }, 500);

    return () => window.clearTimeout(timer);
  }, [selectedSnapshot, sharePath, status]);

  useEffect(() => {
    if (status !== "ready" || snapshots.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return;
      }
      if (e.key === "ArrowLeft") {
        setSelectedIndex((prev) => Math.max(0, prev - 1));
      } else if (e.key === "ArrowRight") {
        setSelectedIndex((prev) => Math.min(snapshots.length - 1, prev + 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [snapshots.length, status]);

  const whatIfBaseline = useMemo(
    () => (selectedSnapshot ? selectWhatIfBaseline(baselineMode, selectedSnapshot, liveBaseline) : null),
    [baselineMode, liveBaseline, selectedSnapshot],
  );
  const whatIfBaselineInputs = whatIfBaseline?.inputs;

  const evaluation = useMemo(() => {
    if (!whatIfBaselineInputs) return null;
    return evaluateWhatIf(whatIfBaselineInputs, overrides);
  }, [overrides, whatIfBaselineInputs]);

  const hasWhatIfOverrides = Object.keys(overrides).length > 0;
  const analogQueryMode: "replay" | "what-if" =
    activeTab === "what-if" || hasWhatIfOverrides ? "what-if" : "replay";

  const analogs = useMemo(() => {
    if (!payload || !selectedSnapshot) return [];
    const queryPillars =
      analogQueryMode === "what-if" && evaluation
        ? evaluation.stressed.pillars
        : selectedSnapshot.score.pillars;
    return findHistoricalAnalogs({
      queryPillars,
      snapshots: payload.dataset.snapshots,
      pillarStats: payload.dataset.pillarStats,
      episodes: payload.episodes,
      topK: 5,
      minOverlap: 6,
      exclusionWeeks: 26,
      excludeAroundDate:
        analogQueryMode === "replay" ? selectedSnapshot.weekEndDate : null,
    });
  }, [analogQueryMode, evaluation, payload, selectedSnapshot]);

  const handleChangeOverride = useCallback((key: WhatIfControlKey, value: number) => {
    setActivePreset(undefined);
    setOverrides((prev) => ({ ...prev, [key]: value }));
  }, []);

  const handleClearOverride = useCallback((key: WhatIfControlKey) => {
    setActivePreset(undefined);
    setOverrides((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const handleApplyPreset = useCallback((presetId: ShockPresetId) => {
    const preset = SHOCK_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setActivePreset(presetId);
    setOverrides({ ...preset.overrides });
  }, []);

  const handleResetOverrides = useCallback(() => {
    setActivePreset(undefined);
    setOverrides({});
  }, []);

  const handleJumpToWeek = useCallback(
    (weekEndDate: string) => {
      const idx = snapshots.findIndex((s) => s.weekEndDate >= weekEndDate);
      if (idx >= 0) {
        setSelectedIndex(idx);
        setActiveTab("replay");
      }
    },
    [snapshots],
  );

  const handleCopyShareLink = useCallback(async () => {
    if (typeof window === "undefined") return;
    try {
      await navigator.clipboard.writeText(new URL(sharePath, window.location.href).href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard optional in non-secure contexts
    }
  }, [sharePath]);

  return (
    <TooltipProvider>
      <main className="tm-shell">
        <Tabs
          value={activeTab}
          onValueChange={(val) => setActiveTab(val as TimeMachineViewTab)}
        >
          {/* Sticky Floating Gallery Pill Topbar */}
          <header className="macro-topbar">
            <div className="macro-topbar-inner">
              <Link
                href="/"
                className="brand-pill shrink-0"
                aria-label={t("nav.home")}
              >
                <span className="brand-mark" aria-hidden="true">MM</span>
                <span className="whitespace-nowrap text-[13.5px] font-semibold tracking-[-0.015em] text-[var(--tm-ink)]">
                  {t("nav.timeMachine")}
                </span>
              </Link>

              {/* Single Unified Segmented Nav */}
              {status === "ready" && (
                <TabsList className="nav-pills h-auto max-w-full bg-[var(--tm-mat)] p-[3px] shadow-none">
                  <TabsTrigger
                    value="replay"
                    className="gap-1.5 whitespace-nowrap rounded-full border border-transparent px-2.5 py-1 text-[12px] font-medium text-[var(--tm-ink-secondary)] shadow-none transition-all hover:text-[var(--tm-ink)] data-[state=active]:border-[var(--tm-border-strong)] data-[state=active]:bg-[var(--tm-pill-active)] data-[state=active]:text-[var(--tm-ink)] data-[state=active]:shadow-xs"
                  >
                    <History className="size-3.5" />
                    {t("tm.tab.replay")}
                  </TabsTrigger>
                  <TabsTrigger
                    value="what-if"
                    className="gap-1.5 whitespace-nowrap rounded-full border border-transparent px-2.5 py-1 text-[12px] font-medium text-[var(--tm-ink-secondary)] shadow-none transition-all hover:text-[var(--tm-ink)] data-[state=active]:border-[var(--tm-border-strong)] data-[state=active]:bg-[var(--tm-pill-active)] data-[state=active]:text-[var(--tm-ink)] data-[state=active]:shadow-xs"
                  >
                    <SlidersHorizontal className="size-3.5" />
                    {t("tm.tab.whatIf")}
                  </TabsTrigger>
                  <TabsTrigger
                    value="analogs"
                    className="gap-1.5 whitespace-nowrap rounded-full border border-transparent px-2.5 py-1 text-[12px] font-medium text-[var(--tm-ink-secondary)] shadow-none transition-all hover:text-[var(--tm-ink)] data-[state=active]:border-[var(--tm-border-strong)] data-[state=active]:bg-[var(--tm-pill-active)] data-[state=active]:text-[var(--tm-ink)] data-[state=active]:shadow-xs"
                  >
                    <Activity className="size-3.5" />
                    {t("tm.tab.analogs")}
                  </TabsTrigger>
                  <TabsTrigger
                    value="card"
                    className="gap-1.5 whitespace-nowrap rounded-full border border-transparent px-2.5 py-1 text-[12px] font-medium text-[var(--tm-ink-secondary)] shadow-none transition-all hover:text-[var(--tm-ink)] data-[state=active]:border-[var(--tm-border-strong)] data-[state=active]:bg-[var(--tm-pill-active)] data-[state=active]:text-[var(--tm-ink)] data-[state=active]:shadow-xs"
                  >
                    <ImageDown className="size-3.5" />
                    {t("tm.tab.card")}
                  </TabsTrigger>
                </TabsList>
              )}

              {/* Right Utility Bar */}
              <div className="flex max-w-full flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyShareLink}
                  className="ctrl-pill px-2.5"
                  aria-label={copied ? t("tm.copied") : t("tm.copyLink")}
                  title={copied ? t("tm.copied") : t("tm.copyLink")}
                >
                  {copied ? (
                    <Check className="size-3.5 text-[var(--tm-positive)]" />
                  ) : (
                    <Share2 className="size-3.5" />
                  )}
                </button>
                <Link
                  href="/"
                  className="ctrl-pill"
                  aria-label={t("tm.backToMonitor")}
                >
                  <ArrowLeft className="size-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">{t("tm.backToMonitor")}</span>
                </Link>
                <ThemeSwitcher />
                <LanguageSwitcher />
              </div>
            </div>
          </header>

          <div className="macro-workspace">
            {/* Blueprint Hero Strip */}
            <section className="relative overflow-hidden border-b border-dashed border-[var(--tm-dashed)] px-5 py-7 sm:px-8 lg:px-12">
              <div className="hero-dot-backdrop" aria-hidden="true" />
              <div className="relative mb-5 flex flex-wrap items-center justify-between gap-3">
                <span className="live-chip">
                  <span className="live-dot" aria-hidden="true" />
                  <span>
                    {payload
                      ? `${payload.dataset.startDate} → ${payload.dataset.endDate} · ${payload.dataset.weekCount}w`
                      : t("tm.eyebrow")}
                  </span>
                </span>
                <span className="tm-mono text-[11.5px] text-[var(--tm-ink-muted)]">
                  ← / → macro-risk-v2-alpha
                </span>
              </div>
              <div className="relative flex flex-wrap items-end justify-between gap-4">
                <div className="max-w-3xl">
                  <p className="tm-mono mb-2 inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.12em] text-[var(--tm-ink-muted)]">
                    <span className="eyebrow-dot" aria-hidden="true" />
                    {t("tm.eyebrow")}
                  </p>
                  <h1 className="font-display text-3xl font-semibold leading-[1.06] tracking-[-0.036em] text-[var(--tm-ink)] sm:text-4xl">
                    {t("tm.title")}
                  </h1>
                </div>
                <p className="max-w-md text-[14px] leading-relaxed text-[var(--tm-ink-secondary)]">
                  {t("tm.subtitle")}
                </p>
              </div>
            </section>

            <div className="px-5 py-7 sm:px-8 lg:px-12">
              {status === "loading" && (
                <div className="flex items-center justify-center gap-3 rounded-2xl border border-[var(--tm-border)] bg-[var(--tm-surface)] py-24 text-sm text-[var(--tm-ink-muted)]">
                  <LoaderCircle className="size-5 animate-spin text-[var(--tm-accent)]" />
                  <span>{t("tm.loading")}</span>
                </div>
              )}

              {status === "error" && (
                <div className="rounded-2xl border border-[var(--tm-danger)]/40 bg-[var(--tm-surface)] py-14 text-center text-sm text-[var(--tm-danger)]">
                  {t("tm.error")}
                </div>
              )}

              {status === "ready" && payload && selectedSnapshot && whatIfBaseline && evaluation && (
                <div className="space-y-5">
                  <TabsContent value="replay" className="m-0 space-y-5 focus-visible:outline-none">
                    <CrisisScrubberChart
                      snapshots={payload.dataset.snapshots}
                      episodes={payload.episodes}
                      selectedIndex={selectedIndex}
                      onSelectIndex={setSelectedIndex}
                    />
                    <PlayheadInspector
                      snapshot={selectedSnapshot}
                      annotations={payload.annotations}
                    />
                  </TabsContent>

                  <TabsContent value="what-if" className="m-0 focus-visible:outline-none">
                    <WhatIfSliders
                      baselineMode={baselineMode}
                      onChangeBaselineMode={setBaselineMode}
                      liveAvailable={liveBaseline !== null}
                      selectedWeekDate={selectedSnapshot.weekEndDate}
                      baselineInputs={whatIfBaselineInputs ?? selectedSnapshot.inputs}
                      overrides={overrides}
                      activePreset={activePreset}
                      evaluation={evaluation}
                      onChangeOverride={handleChangeOverride}
                      onClearOverride={handleClearOverride}
                      onApplyPreset={handleApplyPreset}
                      onResetOverrides={handleResetOverrides}
                    />
                  </TabsContent>

                  <TabsContent value="analogs" className="m-0 focus-visible:outline-none">
                    <AnalogCards
                      analogs={analogs}
                      queryMode={analogQueryMode}
                      scrubbedWeekDate={selectedSnapshot.weekEndDate}
                      onJumpToWeek={handleJumpToWeek}
                    />
                  </TabsContent>

                  <TabsContent value="card" className="m-0 focus-visible:outline-none">
                    <RegimeCardExporter
                      snapshot={selectedSnapshot}
                      whatIfBaseline={whatIfBaseline}
                      evaluation={evaluation}
                      analogs={analogs}
                    />
                  </TabsContent>
                </div>
              )}
            </div>
          </div>
        </Tabs>
      </main>
    </TooltipProvider>
  );
}
