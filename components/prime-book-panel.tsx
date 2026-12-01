"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, BookOpen, ExternalLink, LoaderCircle } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { GallerySelect } from "@/components/ui/gallery-select";
import { PRIME_BOOK_RANGES, type PrimeBookPoint, type PrimeBookRange, type PrimeBookResponse } from "@/lib/data/prime-book";
import { useI18n } from "@/lib/i18n";
import { cacheExpiresAt, useAutoRefresh } from "@/lib/use-auto-refresh";
import { useChartSize } from "@/lib/use-chart-size";
import { cn } from "@/lib/utils";

const PAD = { top: 22, right: 24, bottom: 34, left: 48 };

const COPY = {
  en: {
    eyebrow: "Positioning · Provider-separated evidence", title: "Prime Book positioning",
    description: "Institutional crowding and directional risk appetite from licensed prime-broker observations. Context only—not a trading signal.",
    loading: "Loading Prime Book history", endpointError: "The Prime Book endpoint could not be loaded.",
    unavailable: "Licensed positioning data is not configured", sourceGate: "The panel will remain empty until a source and dashboard-display rights are documented.",
    provider: "Provider", gross: "Gross leverage", net: "Net leverage", ratio: "Long / Short", momentum: "Momentum L/S",
    percentile: "historical percentile", week: "1W", month: "1M", quarter: "3M", observations: "observations",
    stale: "Latest provider observation is stale", ratioWarning: "Gross, Net, and reported L/S need review", methodology: "Methodology / universe",
    derived: "Derived from Gross and Net", noMomentum: "Not supplied", refresh: "Refresh Prime Book panel", exact: "Exact provider values",
    publicEyebrow: "Public regulatory aggregate · OFR", publicTitle: "Public Form PF hedge-fund positioning",
    publicDescription: "Quarterly aggregate equity exposures from qualifying hedge funds filing SEC Form PF. This is a delayed structural baseline—not a prime-broker client book or trading signal.",
    publicGross: "Gross equity / NAV", publicNet: "Net equity / NAV", quarterOverQuarter: "QoQ", yearOverYear: "1Y",
    publicStale: "The latest OFR Form PF vintage may be delayed", publicGuardrail: "Public aggregate—not Goldman, Morgan Stanley, or J.P. Morgan Prime Book data.", publicLimitation: "OFR Form PF does not publish a momentum long/short ratio; that metric is omitted here.",
  },
  "zh-CN": {
    eyebrow: "仓位 · 按供应商分隔的证据", title: "Prime Book 对冲基金仓位", description: "基于获授权的主经纪商数据观察机构拥挤度与方向性风险偏好。仅作背景，不是交易信号。",
    loading: "正在加载 Prime Book 历史", endpointError: "无法加载 Prime Book 接口。", unavailable: "尚未配置获授权的仓位数据", sourceGate: "在记录数据来源及看板展示权之前，本面板将保持为空。",
    provider: "供应商", gross: "总杠杆", net: "净杠杆", ratio: "多空比", momentum: "动量多空比", percentile: "历史百分位", week: "1周", month: "1月", quarter: "3月", observations: "个观测",
    stale: "最新供应商观测已过期", ratioWarning: "总杠杆、净杠杆与公布多空比需要复核", methodology: "方法 / 样本范围", derived: "由总杠杆和净杠杆推导", noMomentum: "未提供", refresh: "刷新 Prime Book 面板", exact: "供应商精确值",
    publicEyebrow: "公开监管汇总 · OFR", publicTitle: "公开 Form PF 对冲基金仓位", publicDescription: "基于提交 SEC Form PF 的合资格对冲基金季度股票风险汇总。这是有延迟的结构性基准，并非主经纪商客户账簿或交易信号。",
    publicGross: "股票总敞口 / NAV", publicNet: "股票净敞口 / NAV", quarterOverQuarter: "环比", yearOverYear: "1年", publicStale: "最新 OFR Form PF 数据版本可能延迟", publicGuardrail: "公开汇总数据，并非高盛、摩根士丹利或摩根大通 Prime Book 数据。", publicLimitation: "OFR Form PF 不发布动量多空比；此处省略该指标。",
  },
  "zh-TW": {
    eyebrow: "部位 · 按供應商分隔的證據", title: "Prime Book 對沖基金部位", description: "根據獲授權的主經紀商資料觀察機構擁擠度與方向性風險偏好。僅作背景，不是交易訊號。",
    loading: "正在載入 Prime Book 歷史", endpointError: "無法載入 Prime Book 介面。", unavailable: "尚未設定獲授權的部位資料", sourceGate: "在記錄資料來源及看板展示權之前，本面板將保持空白。",
    provider: "供應商", gross: "總槓桿", net: "淨槓桿", ratio: "多空比", momentum: "動量多空比", percentile: "歷史百分位", week: "1週", month: "1月", quarter: "3月", observations: "個觀測",
    stale: "最新供應商觀測已過期", ratioWarning: "總槓桿、淨槓桿與公布多空比需要複核", methodology: "方法 / 樣本範圍", derived: "由總槓桿和淨槓桿推導", noMomentum: "未提供", refresh: "重新整理 Prime Book 面板", exact: "供應商精確值",
    publicEyebrow: "公開監管彙總 · OFR", publicTitle: "公開 Form PF 對沖基金部位", publicDescription: "根據提交 SEC Form PF 的合資格對沖基金季度股票風險彙總。這是有延遲的結構性基準，並非主經紀商客戶帳簿或交易訊號。",
    publicGross: "股票總曝險 / NAV", publicNet: "股票淨曝險 / NAV", quarterOverQuarter: "季比", yearOverYear: "1年", publicStale: "最新 OFR Form PF 資料版本可能延遲", publicGuardrail: "公開彙總資料，並非高盛、摩根士丹利或摩根大通 Prime Book 資料。", publicLimitation: "OFR Form PF 不發布動量多空比；此處省略該指標。",
  },
} as const;

type MetricKey = "gross_leverage" | "net_leverage" | "display_long_short_ratio";
const SERIES: Array<{ key: MetricKey; color: string }> = [
  { key: "gross_leverage", color: "var(--tm-positive)" },
  { key: "net_leverage", color: "var(--tm-warning)" },
  { key: "display_long_short_ratio", color: "var(--tm-accent)" },
];

function signed(value: number | null) {
  return value === null ? "—" : `${value > 0 ? "+" : ""}${value.toFixed(2)}`;
}

function dateLabel(value: string, locale: string) {
  return new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", year: "2-digit", timeZone: "UTC" })
    .format(new Date(`${value}T00:00:00Z`));
}

function geometry(points: readonly PrimeBookPoint[], width: number, height: number) {
  if (!points.length) return null;
  const allValues = points.flatMap((point) => SERIES.map(({ key }) => point[key]).filter((value): value is number => typeof value === "number"));
  if (!allValues.length) return null;
  const min = Math.min(...allValues);
  const max = Math.max(...allValues);
  const span = Math.max(0.2, max - min);
  const axisPadding = span * 0.12;
  const yMin = min < 0 ? min - axisPadding : Math.max(0, min - axisPadding);
  const yMax = max + axisPadding;
  const plotWidth = width - PAD.left - PAD.right;
  const plotHeight = height - PAD.top - PAD.bottom;
  const x = (index: number) => PAD.left + (points.length === 1 ? plotWidth / 2 : index / (points.length - 1) * plotWidth);
  const y = (value: number) => PAD.top + (yMax - value) / (yMax - yMin) * plotHeight;
  return { x, y, yMin, yMax };
}

export function PrimeBookPanel() {
  const { locale, intlLocale, t } = useI18n();
  const copy = COPY[locale];
  const [range, setRange] = useState<PrimeBookRange>("3M");
  const [provider, setProvider] = useState("");
  const [payload, setPayload] = useState<PrimeBookResponse | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  const load = useCallback(async (background = false) => {
    const query = new URLSearchParams({ range });
    if (provider) query.set("provider", provider);
    try {
      const response = await fetch(`/api/positioning/prime-book?${query}`, { cache: "no-store" });
      if (!response.ok) throw new Error(`Prime Book endpoint returned ${response.status}.`);
      const next = (await response.json()) as PrimeBookResponse;
      setPayload(next);
      setStatus("ready");
    } catch {
      if (!background) setStatus("error");
    }
  }, [provider, range]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(false); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  useAutoRefresh(() => void load(true), {
    expiresAt: cacheExpiresAt(payload?.generatedAt),
  });

  const { ref: chartRef, width, height } = useChartSize(280);
  const chart = useMemo(() => geometry(payload?.points ?? [], width, height), [payload?.points, width, height]);
  const isPublicFormPf = payload?.sourceMode === "public-form-pf";
  const metricCards = payload ? [
    { label: isPublicFormPf ? copy.publicGross : copy.gross, summary: payload.metrics.grossLeverage },
    { label: isPublicFormPf ? copy.publicNet : copy.net, summary: payload.metrics.netLeverage },
    { label: copy.ratio, summary: payload.metrics.longShortRatio },
    ...(!isPublicFormPf ? [{ label: copy.momentum, summary: payload.metrics.momentumLongShortRatio }] : []),
  ] : [];

  return (
    <section className="mt-4" aria-labelledby="prime-book-title">
      <Card className="overflow-hidden rounded-2xl border-[var(--tm-border)] bg-[var(--tm-surface)] shadow-none">
        <CardHeader className="gap-4 border-b border-[var(--tm-border)] lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="tm-mono mb-2 inline-flex items-center gap-2 text-[10.5px] font-medium uppercase tracking-[0.12em] text-[var(--tm-ink-muted)]">
              <span className="eyebrow-dot" aria-hidden="true" />
              {isPublicFormPf ? copy.publicEyebrow : copy.eyebrow}
            </p>
            <CardTitle id="prime-book-title" className="font-display text-2xl font-semibold tracking-[-0.03em] text-[var(--tm-ink)]">{isPublicFormPf ? copy.publicTitle : copy.title}</CardTitle>
            <p className="mt-2 max-w-3xl text-xs leading-5 text-[var(--tm-ink-secondary)]">{isPublicFormPf ? copy.publicDescription : copy.description}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {payload && payload.providers.length > 1 && (
              <GallerySelect
                variant="pill"
                align="end"
                label={copy.provider}
                value={provider || payload.provider || ""}
                onValueChange={(next) => {
                  setStatus("loading");
                  setProvider(next);
                }}
                options={payload.providers.map((item) => ({ value: item.provider, label: item.provider }))}
                className="max-w-52"
              />
            )}
            <div className="flex rounded-full border border-[var(--tm-border)] bg-[var(--tm-recessed)] p-1">
              {PRIME_BOOK_RANGES.map((option) => (
                <button key={option} onClick={() => { setStatus("loading"); setRange(option); }} className={cn("tm-mono rounded-full px-2.5 py-1 text-[10px] font-medium transition-colors", range === option ? "bg-[var(--tm-cta-bg)] text-[var(--tm-cta-fg)]" : "text-[var(--tm-ink-muted)] hover:text-[var(--tm-ink)]")}>{option}</button>
              ))}
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-4 sm:p-6">
          {status === "loading" && !payload && <div className="grid min-h-56 place-items-center"><LoaderCircle className="size-5 animate-spin text-[#718079]" aria-label={copy.loading} /></div>}
          {status === "error" && !payload && <div className="grid min-h-48 place-items-center rounded-2xl border border-[#e3beb7] bg-[#f6e7e3] p-6 text-xs text-[#813d35]">{copy.endpointError}</div>}
          {payload?.freshness === "unavailable" && (
            <div className="grid min-h-52 place-items-center rounded-2xl border border-[#dfcfaa] bg-[#f5ecd8] p-6 text-center">
              <div><BookOpen className="mx-auto mb-3 size-6 text-[#805c22]" /><p className="font-semibold text-[#6e4e1d]">{copy.unavailable}</p><p className="mt-1 max-w-xl text-xs leading-5 text-[#805c22]">{copy.sourceGate}</p><p className="mt-2 max-w-xl text-[10px] leading-4 text-[#8e7040]">{payload.errorMessage}</p></div>
            </div>
          )}
          {payload && payload.latest && chart && (
            <>
              <div className={cn("grid gap-3", isPublicFormPf ? "sm:grid-cols-3" : "sm:grid-cols-2 xl:grid-cols-4")}>
                {metricCards.map(({ label, summary }) => (
                  <div key={label} className="rounded-2xl border border-[#e0e3de] bg-white/45 p-3">
                    <p className="text-[8px] font-bold tracking-[.14em] text-[#78857f]">{label.toUpperCase()}</p>
                    <p className="mt-1 text-xl font-semibold">{summary ? `${summary.value.toFixed(2)}x` : "—"}</p>
                    {summary ? isPublicFormPf
                      ? <div className="mt-2 grid grid-cols-3 gap-1 text-[8px] text-[#7b8882]"><span>{copy.quarterOverQuarter}<b className="block text-[#405149]">{signed(summary.change3M)}</b></span><span>{copy.yearOverYear}<b className="block text-[#405149]">{signed(summary.change1Y)}</b></span><span>%ile<b className="block text-[#405149]">{summary.percentile.toFixed(0)}</b></span></div>
                      : <div className="mt-2 grid grid-cols-4 gap-1 text-[8px] text-[#7b8882]"><span>{copy.week}<b className="block text-[#405149]">{signed(summary.change1W)}</b></span><span>{copy.month}<b className="block text-[#405149]">{signed(summary.change1M)}</b></span><span>{copy.quarter}<b className="block text-[#405149]">{signed(summary.change3M)}</b></span><span>%ile<b className="block text-[#405149]">{summary.percentile.toFixed(0)}</b></span></div>
                      : <p className="mt-2 text-[9px] text-[#8b9691]">{copy.noMomentum}</p>}
                  </div>
                ))}
              </div>
              <div ref={chartRef} className="mt-4 rounded-2xl border border-[var(--tm-border)] bg-[var(--tm-recessed)] p-2 sm:p-4">
                <div className="tm-mono mb-2 flex flex-wrap gap-4 text-[10px] font-medium text-[var(--tm-ink-secondary)]">{SERIES.map(({ key, color }) => <span key={key} className="flex items-center gap-1.5"><i className="h-0.5 w-5" style={{ backgroundColor: color }} />{key === "gross_leverage" ? (isPublicFormPf ? copy.publicGross : copy.gross) : key === "net_leverage" ? (isPublicFormPf ? copy.publicNet : copy.net) : copy.ratio}</span>)}</div>
                <svg viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full" role="img" aria-label={`${isPublicFormPf ? copy.publicTitle : copy.title}: ${copy.exact}`}>
                  {[0, .5, 1].map((fraction) => { const value = chart.yMin + (chart.yMax - chart.yMin) * fraction; const y = chart.y(value); return <g key={fraction}><line x1={PAD.left} x2={width - PAD.right} y1={y} y2={y} stroke="var(--tm-border)" /><text x={PAD.left - 8} y={y + 3} textAnchor="end" fontSize="10" className="tm-mono" fill="var(--tm-ink-muted)">{value.toFixed(2)}</text></g>; })}
                  {SERIES.map(({ key, color }) => {
                    const eligible = payload.points.map((point, index) => ({ point, index, value: point[key] })).filter((item): item is { point: PrimeBookPoint; index: number; value: number } => typeof item.value === "number");
                    const path = eligible.map((item, index) => `${index ? "L" : "M"}${chart.x(item.index).toFixed(2)},${chart.y(item.value).toFixed(2)}`).join(" ");
                    return <g key={key}><path d={path} fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />{eligible.map(({ point, index, value }) => <circle key={point.date} cx={chart.x(index)} cy={chart.y(value)} r="3" fill={color} tabIndex={0} aria-label={`${dateLabel(point.date, intlLocale)}: ${value.toFixed(3)}`}><title>{`${dateLabel(point.date, intlLocale)} · ${value.toFixed(3)}x · ${payload.provider}`}</title></circle>)}</g>;
                  })}
                  <text x={PAD.left} y={height - 8} fontSize="10" fill="#708079">{dateLabel(payload.points[0].date, intlLocale)}</text><text x={width - PAD.right} y={height - 8} textAnchor="end" fontSize="10" fill="#708079">{dateLabel(payload.points.at(-1)!.date, intlLocale)}</text>
                </svg>
              </div>
              <div className="mt-3 flex flex-wrap items-start justify-between gap-3 text-[9px] leading-4 text-[#7b8882]">
                <span><strong>{payload.provider}</strong> · {payload.points.length} {copy.observations} · {dateLabel(payload.latest.date, intlLocale)} · {payload.latest.methodology} · {payload.latest.universe}</span>
                {payload.latest.source_url ? <a href={payload.latest.source_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-[#175f47] hover:underline">{t("common.source")} <ExternalLink className="size-3" /></a> : <span>{payload.latest.source_reference}</span>}
              </div>
              {isPublicFormPf && <p className="mt-3 rounded-xl border border-[var(--tm-accent)]/30 bg-[var(--tm-recessed)] p-3 text-[11px] leading-5 text-[var(--tm-ink-secondary)]">{copy.publicGuardrail}</p>}
              {isPublicFormPf && <p className="mt-2 text-[10px] leading-4 text-[var(--tm-ink-muted)]">{copy.publicLimitation}</p>}
              {payload.freshness === "stale" && <Badge variant="outline" className="mt-3 border-[#dfcfaa] bg-[#f5ecd8] text-[#805c22]">{payload.lastKnown ? t("common.lastKnown") : isPublicFormPf ? copy.publicStale : copy.stale}</Badge>}
              {payload.dataQuality.warnings.length > 0 && <div className="mt-3 flex gap-2 rounded-xl border border-[#e3beb7] bg-[#f6e7e3] p-3 text-[10px] text-[#813d35]"><AlertTriangle className="size-4 shrink-0" /><span>{copy.ratioWarning}: {payload.dataQuality.warnings.join(" ")}</span></div>}
            </>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
