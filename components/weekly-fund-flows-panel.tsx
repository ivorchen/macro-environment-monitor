"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ExternalLink,
  LoaderCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  trailingFourWeekSums,
  type FundFlowsResponse,
} from "@/lib/data/fund-flows";
import { useI18n } from "@/lib/i18n";
import { cacheExpiresAt, useAutoRefresh } from "@/lib/use-auto-refresh";
import { useChartSize } from "@/lib/use-chart-size";

const PADDING = { top: 20, right: 22, bottom: 34, left: 52 };

const COPY = {
  en: {
    missing: "Unavailable",
    eyebrow: "Fund flows · ICI public data",
    title: "Weekly fund flows",
    description:
      "Estimated weekly mutual fund net flows and ETF net issuance, in USD millions. Positive values indicate net inflows.",
    loading: "Loading weekly fund flows",
    error: "The fund-flow endpoint could not be loaded.",
    unavailable: "Weekly fund flows are unavailable",
    noData: "No eligible weekly observations are available.",
    latest: "Latest week",
    domestic: "Domestic equity",
    world: "World equity",
    bonds: "Bonds",
    etf: "ETF / mutual split",
    etfDomestic: "ETF domestic",
    mutualDomestic: "Mutual fund domestic",
    trailing: "Trailing 4-week sum",
    chart: "Signed weekly domestic flows",
    source: "Investment Company Institute (ICI)",
    updated: "Retrieved {value}",
    stale: "Latest source data may be stale",
    refresh: "Refresh fund flows",
    usd: "USD millions",
    insufficient: "Not enough complete consecutive weeks",
    retry: "Refresh failed. Showing the last available observation.",
  },
  "zh-CN": {
    missing: "暂无数据",
    eyebrow: "基金流量 · ICI 公开数据",
    title: "每周基金流量",
    description:
      "共同基金每周净流量与 ETF 净发行额估计值，单位为百万美元。正值表示净流入。",
    loading: "正在加载每周基金流量",
    error: "无法加载基金流量接口。",
    unavailable: "每周基金流量不可用",
    noData: "暂无符合条件的每周观测。",
    latest: "最新周",
    domestic: "美国股票",
    world: "全球股票",
    bonds: "债券",
    etf: "ETF / 共同基金拆分",
    etfDomestic: "ETF 美国股票",
    mutualDomestic: "共同基金美国股票",
    trailing: "过去 4 周合计",
    chart: "每周美国股票净流量",
    source: "Investment Company Institute (ICI)",
    updated: "获取于 {value}",
    stale: "最新来源数据可能已滞后",
    refresh: "刷新基金流量",
    usd: "百万美元",
    insufficient: "完整连续周数不足",
    retry: "刷新失败；正在显示上一次可用观测。",
  },
  "zh-TW": {
    missing: "暫無資料",
    eyebrow: "基金流量 · ICI 公開資料",
    title: "每週基金流量",
    description:
      "共同基金每週淨流量與 ETF 淨發行額估計值，單位為百萬美元。正值表示淨流入。",
    loading: "正在載入每週基金流量",
    error: "無法載入基金流量介面。",
    unavailable: "每週基金流量無法使用",
    noData: "暫無符合條件的每週觀測。",
    latest: "最新週",
    domestic: "美國股票",
    world: "全球股票",
    bonds: "債券",
    etf: "ETF / 共同基金拆分",
    etfDomestic: "ETF 美國股票",
    mutualDomestic: "共同基金美國股票",
    trailing: "過去 4 週合計",
    chart: "每週美國股票淨流量",
    source: "Investment Company Institute (ICI)",
    updated: "擷取於 {value}",
    stale: "最新來源資料可能已滯後",
    refresh: "重新整理基金流量",
    usd: "百萬美元",
    insufficient: "完整連續週數不足",
    retry: "重新整理失敗；正在顯示上一次可用觀測。",
  },
} as const;

const dateLabel = (value: string, locale: string) =>
  new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    year: "2-digit",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
const dateTimeLabel = (value: string, locale: string) =>
  new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));

export function WeeklyFundFlowsPanel() {
  const { locale, intlLocale } = useI18n();
  const copy = COPY[locale];
  const numbers = new Intl.NumberFormat(intlLocale, {
    signDisplay: "exceptZero",
  });
  const signed = (value: number | null) =>
    value === null ? copy.missing : numbers.format(value);
  const [payload, setPayload] = useState<FundFlowsResponse | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const load = useCallback(async (background = false) => {
    try {
      const response = await fetch("/api/fund-flows", { cache: "no-store" });
      if (!response.ok) throw new Error(String(response.status));
      const next = (await response.json()) as FundFlowsResponse;
      setPayload(next);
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
  const weeks = useMemo(
    () =>
      [...(payload?.weeks ?? [])]
        .sort((a, b) => a.weekEnding.localeCompare(b.weekEnding))
        .slice(-13),
    [payload?.weeks],
  );
  const latest = weeks.at(-1) ?? null;
  const trailing = useMemo(() => trailingFourWeekSums(weeks), [weeks]);
  const { ref: chartRef, width, height } = useChartSize(260);
  const chart = useMemo(() => {
    if (!weeks.some((week) => week.domestic !== null)) return null;
    const first = Date.parse(`${weeks[0].weekEnding}T00:00:00Z`);
    const last = Date.parse(`${weeks.at(-1)!.weekEnding}T00:00:00Z`);
    const range = Math.max(1, last - first);
    const plotWidth = width - PADDING.left - PADDING.right;
    const plotHeight = height - PADDING.top - PADDING.bottom;
    const x = (date: string) => {
      const fraction = first === last ? 0.5 : (Date.parse(`${date}T00:00:00Z`) - first) / range;
      return PADDING.left + fraction * plotWidth;
    };
    const max = Math.max(
      ...weeks.map((week) => Math.abs(week.domestic ?? 0)),
      1,
    );
    const y = (value: number) => PADDING.top + ((max - value) / (2 * max)) * plotHeight;
    return {
      x,
      y,
      zero: y(0),
      barWidth: Math.min(34, (plotWidth / weeks.length) * 0.55),
    };
  }, [weeks, width, height]);
  const metric = (label: string, value: number | null) => (
    <div className="rounded-xl border border-[var(--tm-border)] bg-[var(--tm-recessed)] p-3.5">
      <p className="tm-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--tm-ink-muted)]">
        {label}
      </p>
      <p className="tm-mono mt-1 text-xl font-semibold text-[var(--tm-ink)]">{signed(value)}</p>
      <p className="tm-mono mt-1 text-[10px] text-[var(--tm-ink-muted)]">{copy.usd}</p>
    </div>
  );
  return (
    <section className="mt-4" aria-labelledby="fund-flows-title">
      <Card className="overflow-hidden rounded-2xl border-[var(--tm-border)] bg-[var(--tm-surface)] shadow-none">
        <CardHeader className="gap-4 border-b border-[var(--tm-border)] lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="tm-mono mb-2 inline-flex items-center gap-2 text-[10.5px] font-medium uppercase tracking-[0.12em] text-[var(--tm-ink-muted)]">
              <span className="eyebrow-dot" aria-hidden="true" />
              {copy.eyebrow}
            </p>
            <CardTitle
              id="fund-flows-title"
              className="font-display text-2xl font-semibold tracking-[-0.03em] text-[var(--tm-ink)]"
            >
              {copy.title}
            </CardTitle>
            <p className="mt-2 max-w-3xl text-xs leading-5 text-[var(--tm-ink-secondary)]">
              {copy.description}
            </p>
          </div>
        </CardHeader>
        <CardContent className="p-4 sm:p-6">
          {state === "loading" && !payload && (
            <div className="grid min-h-56 place-items-center">
              <LoaderCircle
                className="size-5 animate-spin text-[#718079]"
                aria-label={copy.loading}
              />
            </div>
          )}
          {state === "error" && !payload && (
            <div className="grid min-h-48 place-items-center rounded-2xl border border-[#e3beb7] bg-[#f6e7e3] p-6 text-xs text-[#813d35]">
              {copy.error}
            </div>
          )}
          {state === "error" && payload && (
            <div className="mb-3 rounded-xl border border-[#e3beb7] bg-[#f6e7e3] p-3 text-xs text-[#813d35]">
              {copy.retry}
            </div>
          )}
          {payload?.status === "unavailable" && (
            <div className="grid min-h-48 place-items-center rounded-2xl border border-[#dfcfaa] bg-[#f5ecd8] p-6 text-center">
              <div>
                <AlertTriangle className="mx-auto mb-3 size-6 text-[#805c22]" />
                <p className="font-semibold text-[#6e4e1d]">
                  {copy.unavailable}
                </p>
                <p className="mt-1 text-xs text-[#805c22]">{copy.noData}</p>
                <a
                  className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#175f47] hover:underline"
                  href="https://www.ici.org/research/stats/combined_flows"
                  target="_blank"
                  rel="noreferrer"
                >
                  {copy.source}
                  <ExternalLink className="size-3" />
                </a>
              </div>
            </div>
          )}
          {payload && payload.status !== "unavailable" && latest && (
            <>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {metric(copy.domestic, latest.domestic)}
                {metric(copy.world, latest.world)}
                {metric(copy.bonds, latest.bonds)}
              </div>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div className="rounded-2xl border border-[#e0e3de] bg-white/45 p-3">
                  <p className="text-[8px] font-bold tracking-[.14em] text-[#78857f]">
                    {copy.etf.toUpperCase()}
                  </p>
                  <div className="mt-2 flex justify-between text-xs">
                    <span>{copy.etfDomestic}</span>
                    <b>{signed(latest.etfDomestic)}</b>
                  </div>
                  <div className="mt-1 flex justify-between text-xs">
                    <span>{copy.mutualDomestic}</span>
                    <b>{signed(latest.mutualDomestic)}</b>
                  </div>
                </div>
                <div className="rounded-2xl border border-[#e0e3de] bg-white/45 p-3">
                  <p className="text-[8px] font-bold tracking-[.14em] text-[#78857f]">
                    {copy.trailing.toUpperCase()}
                  </p>
                  <p className="mt-1 text-xl font-semibold">
                    {signed(trailing?.domestic ?? null)}
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-[9px] text-[#7b8882]">
                    <span>
                      {copy.etfDomestic}
                      <b className="block text-[#405149]">
                        {signed(trailing?.etfDomestic ?? null)}
                      </b>
                    </span>
                    <span>
                      {copy.mutualDomestic}
                      <b className="block text-[#405149]">
                        {signed(trailing?.mutualDomestic ?? null)}
                      </b>
                    </span>
                  </div>
                  <p className="mt-1 text-[9px] text-[#8b9691]">
                    {trailing === null ? copy.insufficient : copy.usd}
                  </p>
                </div>
              </div>
              {chart && (
                <div ref={chartRef} className="mt-4 rounded-2xl border border-[var(--tm-border)] bg-[var(--tm-recessed)] p-2 sm:p-4">
                  <p className="tm-mono mb-2 text-[10px] font-medium text-[var(--tm-ink-secondary)]">
                    {copy.chart}
                  </p>
                  <svg
                    viewBox={`0 0 ${width} ${height}`}
                    className="block h-auto w-full"
                    role="img"
                    aria-label={copy.chart}
                  >
                    <line
                      x1={PADDING.left}
                      x2={width - PADDING.right}
                      y1={chart.zero}
                      y2={chart.zero}
                      stroke="var(--tm-border-strong)"
                    />
                    {weeks.map((week) =>
                      week.domestic === null ? null : (
                        <rect
                          key={week.weekEnding}
                          x={chart.x(week.weekEnding) - chart.barWidth / 2}
                          y={Math.min(chart.zero, chart.y(week.domestic))}
                          width={chart.barWidth}
                          height={Math.abs(chart.y(week.domestic) - chart.zero)}
                          rx="2"
                          fill={week.domestic >= 0 ? "var(--tm-positive)" : "var(--tm-warning)"}
                        >
                          <title>{`${dateLabel(week.weekEnding, intlLocale)} · ${signed(week.domestic)} ${copy.usd}`}</title>
                        </rect>
                      ),
                    )}
                    <text x={PADDING.left} y={height - 8} fontSize="10" className="tm-mono" fill="var(--tm-ink-muted)">
                      {dateLabel(weeks[0].weekEnding, intlLocale)}
                    </text>
                    <text
                      x={width - PADDING.right}
                      y={height - 8}
                      textAnchor="end"
                      fontSize="10"
                      className="tm-mono"
                      fill="var(--tm-ink-muted)"
                    >
                      {dateLabel(latest.weekEnding, intlLocale)}
                    </text>
                  </svg>
                </div>
              )}
              <div className="mt-3 flex flex-wrap items-start justify-between gap-3 text-[9px] leading-4 text-[#7b8882]">
                <span>
                  <strong>{copy.source}</strong> · {copy.latest}{" "}
                  {dateLabel(latest.weekEnding, intlLocale)} ·{" "}
                  {copy.updated.replace(
                    "{value}",
                    dateTimeLabel(payload.generatedAt, intlLocale),
                  )}
                </span>
                <a
                  href="https://www.ici.org/research/stats/combined_flows"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#175f47] hover:underline"
                >
                  {copy.source}
                  <ExternalLink className="size-3" />
                </a>
              </div>
              {payload.status === "stale" && (
                <Badge
                  variant="outline"
                  className="mt-3 border-[#dfcfaa] bg-[#f5ecd8] text-[#805c22]"
                >
                  {copy.stale}
                </Badge>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
