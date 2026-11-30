"use client";
import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, ExternalLink, LoaderCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n";
import { cacheExpiresAt, useAutoRefresh } from "@/lib/use-auto-refresh";
import type { FlowBreadthResponse } from "@/lib/data/flow-breadth";

const COPY = {
  en: { eyebrow: "Flows × breadth · descriptive", title: "Fund flows vs. equal-weight breadth", description: "Compare ICI domestic-equity net flows with RSP relative to SPY over the same release week. This is a timing-aligned description, not a causal signal.", loading: "Loading flow and breadth comparison", error: "The flow/breadth endpoint could not be loaded.", unavailable: "Flow and breadth comparison is unavailable", stale: "Latest source data may be stale", refresh: "Refresh comparison", flow: "Domestic flow", breadth: "RSP / SPY weekly return", source: "Sources: ICI and Nasdaq public ETF history", noData: "No common trading sessions match the available ICI weeks.", missing: "—", usd: "USD millions" },
  "zh-CN": { eyebrow: "资金流 × 市场广度 · 描述性", title: "资金流与等权市场广度", description: "将 ICI 美国股票净流量与同一发布周 RSP 相对 SPY 的表现对比。这是时间对齐的描述，不代表因果关系。", loading: "正在加载资金流与市场广度", error: "无法加载资金流与市场广度接口。", unavailable: "资金流与市场广度对比不可用", stale: "最新来源数据可能已滞后", refresh: "刷新对比", flow: "美国股票资金流", breadth: "RSP / SPY 每周回报", source: "来源：ICI 与 Nasdaq 公共 ETF 历史数据", noData: "没有交易日能与可用的 ICI 周数据匹配。", missing: "—", usd: "百万美元" },
  "zh-TW": { eyebrow: "資金流 × 市場廣度 · 描述性", title: "資金流與等權市場廣度", description: "將 ICI 美國股票淨流量與同一發布週 RSP 相對 SPY 的表現對比。這是時間對齊的描述，不代表因果關係。", loading: "正在載入資金流與市場廣度", error: "無法載入資金流與市場廣度介面。", unavailable: "資金流與市場廣度對比無法使用", stale: "最新來源資料可能已滯後", refresh: "重新整理對比", flow: "美國股票資金流", breadth: "RSP / SPY 每週回報", source: "來源：ICI 與 Nasdaq 公開 ETF 歷史資料", noData: "沒有交易日能與可用的 ICI 週資料匹配。", missing: "—", usd: "百萬美元" },
} as const;

export function FlowBreadthPanel() {
  const { locale, intlLocale } = useI18n();
  const copy = COPY[locale];
  const [payload, setPayload] = useState<FlowBreadthResponse | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const load = useCallback(async (background = false) => {
    try {
      const response = await fetch("/api/flow-breadth", { cache: "no-store" });
      if (!response.ok) throw new Error(String(response.status));
      const next = (await response.json()) as FlowBreadthResponse;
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
  const numbers = new Intl.NumberFormat(intlLocale, { maximumFractionDigits: 1, signDisplay: "exceptZero" });
  return <section className="mt-4" aria-labelledby="flow-breadth-title"><Card className="overflow-hidden rounded-2xl border-[var(--tm-border)] bg-[var(--tm-surface)] shadow-none"><CardHeader className="gap-4 border-b border-[var(--tm-border)] lg:flex-row lg:items-end lg:justify-between"><div><p className="tm-mono mb-2 inline-flex items-center gap-2 text-[10.5px] font-medium uppercase tracking-[0.12em] text-[var(--tm-ink-muted)]"><span className="eyebrow-dot" aria-hidden="true" />{copy.eyebrow}</p><CardTitle id="flow-breadth-title" className="font-display text-2xl font-semibold tracking-[-0.03em] text-[var(--tm-ink)]">{copy.title}</CardTitle><p className="mt-2 max-w-3xl text-xs leading-5 text-[var(--tm-ink-secondary)]">{copy.description}</p></div></CardHeader><CardContent className="p-4 sm:p-6">{state === "loading" && !payload && <div className="grid min-h-48 place-items-center"><LoaderCircle className="size-5 animate-spin text-[var(--tm-ink-muted)]" aria-label={copy.loading} /></div>}{state === "error" && !payload && <p className="rounded-2xl border border-[var(--tm-danger)]/35 bg-[var(--tm-recessed)] p-6 text-xs text-[var(--tm-danger)]">{copy.error}</p>}{payload?.status === "unavailable" && <div className="grid min-h-40 place-items-center rounded-2xl border border-[var(--tm-warning)]/35 bg-[var(--tm-recessed)] p-6 text-center"><div><AlertTriangle className="mx-auto mb-2 size-6 text-[var(--tm-warning)]" /><p className="font-semibold text-[var(--tm-ink)]">{copy.unavailable}</p><p className="mt-1 text-xs text-[var(--tm-ink-secondary)]">{copy.noData}</p><a className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-[var(--tm-accent)] hover:underline" href="https://www.ici.org/research/stats/combined_flows" target="_blank" rel="noreferrer">{copy.source}<ExternalLink className="size-3" /></a></div></div>}{payload && payload.status !== "unavailable" && payload.points.length > 0 && <><div className="grid gap-3 sm:grid-cols-2">{[[copy.flow, payload.points.at(-1)?.domesticFlow, copy.usd], [copy.breadth, payload.points.at(-1)?.rspSpyReturnPct, "%"]].map(([label, value, unit]) => <div key={String(label)} className="rounded-xl border border-[var(--tm-border)] bg-[var(--tm-recessed)] p-3.5"><p className="tm-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--tm-ink-muted)]">{String(label)}</p><p className="tm-mono mt-1 text-xl font-semibold text-[var(--tm-ink)]">{typeof value === "number" ? numbers.format(value) : copy.missing}</p><p className="tm-mono mt-1 text-[10px] text-[var(--tm-ink-muted)]">{unit}</p></div>)}</div><div className="mt-4 overflow-x-auto"><div className="min-w-[560px] space-y-2">{payload.points.map((point) => <div key={point.weekEnding} className="tm-mono grid grid-cols-[100px_1fr_1fr] items-center gap-3 text-xs"><span className="text-[var(--tm-ink-muted)]">{point.weekEnding}</span><span className="text-right text-[var(--tm-ink)]">{typeof point.domesticFlow === "number" ? numbers.format(point.domesticFlow) : copy.missing}</span><span className={point.rspSpyReturnPct === null ? "text-right text-[var(--tm-ink-muted)]" : point.rspSpyReturnPct >= 0 ? "text-right text-[var(--tm-positive)]" : "text-right text-[var(--tm-danger)]"}>{typeof point.rspSpyReturnPct === "number" ? `${numbers.format(point.rspSpyReturnPct)}%` : copy.missing}</span></div>)}</div></div>{payload.status === "stale" && <p className="mt-3 text-[10px] text-[var(--tm-warning)]">{copy.stale}</p>}<p className="mt-4 text-[10px] text-[var(--tm-ink-muted)]">{copy.source}</p></>}</CardContent></Card></section>;
}
