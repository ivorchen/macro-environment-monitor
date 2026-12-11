"use client";

import { useEffect, useState } from "react";
import {
  CalendarClock,
  Check,
  Clipboard,
  ExternalLink,
  FileText,
  TriangleAlert,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { RiskScoreComponent, RiskZone } from "@/lib/risk-score";
import {
  getOptionsScanHorizon,
  getOptionsScanPosture,
  type OptionsScanCandidate,
  type OptionsScanFeed,
  type OptionsScanHorizon,
  type OptionsScanReport,
} from "@/lib/options-scan";
import { useI18n } from "@/lib/i18n";
import { useAutoRefresh } from "@/lib/use-auto-refresh";
import { cn } from "@/lib/utils";

const copy = {
  en: {
    showPrompt: "Show scan prompt",
    promptTitle: "Options scan prompt",
    promptDescription: "Instructions for the premarket options scan.",
    promptLoading: "Loading the scan prompt…",
    promptError: "The scan prompt is unavailable.",
    manualCopy: "Select and copy the prompt text.",
    horizons: "Expiration horizon",
    twoWeeks: "2 weeks",
    oneMonth: "1 month",
    oneYear: "1 year",
    horizonUnavailable: "This report does not cover this horizon.",
    disclaimer: "For informational purposes only. This is not financial advice.",
    reportRegime: "Report regime",
    watchlist: "Watchlist only",
    empty: "No setups qualified for this side.",
    title: "Options scan",
    subtitle: "Ranked long calls and puts across three expiration horizons.",
    report: "Scan report",
    published: "Published",
    nextSession: "Next trading session",
    stale: "Stale",
    refreshed: "Report date",
    session: "Session",
    calls: "Calls",
    puts: "Puts",
    callSetup: "Call setups",
    putSetup: "Put setups",
    noReport: "No scan report is available yet.",
    noReportHelp: "New reports appear here once published.",
    loading: "Loading options scan…",
    error: "The options scan could not be loaded.",
    prompt: "Copy scan prompt",
    copied: "Prompt copied",
    score: "Score",
    coverage: "Coverage",
    asOf: "As of",
    contract: "Contract",
    quote: "Quote",
    bid: "Bid",
    ask: "Ask",
    oi: "OI",
    iv: "IV",
    entry: "Entry",
    price: "Price",
    usd: "USD",
    noMacroSnapshot: "No macro snapshot for this report",
    publicationDisabled: "Publishing unavailable",
    current: "Current",
    delayed: "Delayed",
    prior: "Prior session",
    unverified: "Unverified",
    noContract: "Contract unavailable",
    catalyst: "Catalyst",
    invalidation: "Invalidation",
    risk: "Risk",
    earnings: "Earnings",
    pillars: "Pillars",
    sources: "Sources",
  },
  "zh-CN": {
    showPrompt: "查看扫描提示词",
    promptTitle: "期权扫描提示词",
    promptDescription: "用于生成盘前期权扫描报告。",
    promptLoading: "正在加载扫描提示词…",
    promptError: "扫描提示词暂不可用。",
    manualCopy: "请选择并复制提示词。",
    horizons: "到期周期",
    twoWeeks: "2 周",
    oneMonth: "1 个月",
    oneYear: "1 年",
    horizonUnavailable: "此报告未涵盖该到期周期。",
    disclaimer: "内容仅供参考，不构成财务或投资建议。",
    reportRegime: "报告市场环境",
    watchlist: "仅供观察",
    empty: "此方向没有符合条件的方案。",
    title: "期权扫描",
    subtitle: "按排名查看三个到期周期的看涨与看跌期权。",
    report: "扫描报告",
    published: "已发布",
    nextSession: "下一交易日",
    stale: "已过期",
    refreshed: "报告日期",
    session: "交易日",
    calls: "看涨",
    puts: "看跌",
    callSetup: "看涨方案",
    putSetup: "看跌方案",
    noReport: "暂时没有可用的扫描报告。",
    noReportHelp: "新报告发布后会显示在这里。",
    loading: "正在加载期权扫描…",
    error: "期权扫描加载失败。",
    prompt: "复制扫描提示词",
    copied: "提示词已复制",
    score: "分数",
    coverage: "覆盖率",
    asOf: "截至",
    contract: "合约",
    quote: "报价",
    bid: "买价",
    ask: "卖价",
    oi: "持仓量",
    iv: "隐含波动率",
    entry: "入场",
    price: "价格",
    usd: "美元",
    noMacroSnapshot: "此报告没有宏观快照",
    publicationDisabled: "发布未配置",
    current: "当前",
    delayed: "延迟",
    prior: "上一交易日",
    unverified: "未验证",
    noContract: "合约不可用",
    catalyst: "催化剂",
    invalidation: "失效条件",
    risk: "风险",
    earnings: "财报",
    pillars: "支柱",
    sources: "来源",
  },
  "zh-TW": {
    showPrompt: "查看掃描提示詞",
    promptTitle: "選擇權掃描提示詞",
    promptDescription: "用於產生盤前選擇權掃描報告。",
    promptLoading: "正在載入掃描提示詞…",
    promptError: "掃描提示詞暫不可用。",
    manualCopy: "請選取並複製提示詞。",
    horizons: "到期週期",
    twoWeeks: "2 週",
    oneMonth: "1 個月",
    oneYear: "1 年",
    horizonUnavailable: "此報告未涵蓋該到期週期。",
    disclaimer: "內容僅供參考，不構成財務或投資建議。",
    reportRegime: "報告市場環境",
    watchlist: "僅供觀察",
    empty: "此方向沒有符合條件的方案。",
    title: "選擇權掃描",
    subtitle: "依排名查看三種到期週期的買權與賣權。",
    report: "掃描報告",
    published: "已發布",
    nextSession: "下一交易日",
    stale: "已過期",
    refreshed: "報告日期",
    session: "交易日",
    calls: "看漲",
    puts: "看跌",
    callSetup: "看漲方案",
    putSetup: "看跌方案",
    noReport: "暫時沒有可用的掃描報告。",
    noReportHelp: "新報告發布後會顯示在這裡。",
    loading: "正在載入選擇權掃描…",
    error: "選擇權掃描載入失敗。",
    prompt: "複製掃描提示詞",
    copied: "提示詞已複製",
    score: "分數",
    coverage: "覆蓋率",
    asOf: "截至",
    contract: "合約",
    quote: "報價",
    bid: "買價",
    ask: "賣價",
    oi: "持倉量",
    iv: "隱含波動率",
    entry: "入場",
    price: "價格",
    usd: "美元",
    noMacroSnapshot: "此報告沒有宏觀快照",
    publicationDisabled: "發布未配置",
    current: "目前",
    delayed: "延遲",
    prior: "上一交易日",
    unverified: "未驗證",
    noContract: "合約不可用",
    catalyst: "催化劑",
    invalidation: "失效條件",
    risk: "風險",
    earnings: "財報",
    pillars: "支柱",
    sources: "來源",
  },
} as const;

type Labels = Record<keyof typeof copy.en, string>;

function formatDate(value: string | null | undefined, locale: string, withTime = false) {
  if (!value) return "—";
  const date = new Date(value.includes("T") ? value : `${value}T12:00:00-05:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale === "en" ? "en-CA" : locale, {
    timeZone: "America/Toronto",
    dateStyle: "medium",
    ...(withTime ? { timeStyle: "short" } : {}),
  }).format(date);
}

const regimeBadgeStyle = {
  euphoric: { borderColor: "var(--tm-euphoric)", color: "var(--tm-euphoric)" },
  supportive: { borderColor: "var(--tm-positive)", color: "var(--tm-positive)" },
  mixed: { borderColor: "var(--tm-accent)", color: "var(--tm-accent)" },
  cautious: {
    borderColor: "var(--tm-warning)",
    color: "color-mix(in srgb, var(--tm-warning) 72%, var(--tm-ink))",
  },
  defensive: { borderColor: "var(--tm-danger)", color: "var(--tm-danger)" },
  unavailable: { borderColor: "var(--tm-border)", color: "var(--tm-ink-secondary)" },
} satisfies Record<RiskZone | "unavailable", { borderColor: string; color: string }>;

const quoteStatusLabel = {
  current: "current",
  delayed: "delayed",
  "prior-session": "prior",
  unverified: "unverified",
} as const;

function CandidateCard({
  candidate,
  rank,
  side,
  labels,
  locale,
  pillarLabel,
}: {
  candidate: OptionsScanCandidate;
  rank: number;
  side: "call" | "put";
  labels: Labels;
  locale: string;
  pillarLabel: (id: RiskScoreComponent["id"]) => string;
}) {
  const { contract, changePercent } = candidate;
  return (
    <article className="options-candidate-card grid min-w-0 gap-3 rounded-2xl border border-[var(--tm-border)] bg-[var(--tm-surface)] p-4 sm:p-5">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2.5">
          <span
            className={cn(
              "tm-mono grid size-9 shrink-0 place-items-center rounded-xl border text-sm font-semibold",
              side === "call"
                ? "border-[var(--tm-positive)]/35 bg-[var(--tm-positive)]/10 text-[var(--tm-positive)]"
                : "border-[var(--tm-danger)]/35 bg-[var(--tm-danger)]/10 text-[var(--tm-danger)]",
            )}
          >
            #{rank}
          </span>
          <div className="min-w-0">
            <h3 className="wrap-anywhere text-base font-semibold tracking-[-0.02em] text-[var(--tm-ink)]">
              {candidate.ticker}
            </h3>
            <p className="tm-mono text-[11px] text-[var(--tm-ink-secondary)]">
              {labels.asOf}{" "}
              <time dateTime={candidate.asOf}>{formatDate(candidate.asOf, locale, true)}</time>
            </p>
          </div>
        </div>
        <dl className="min-w-0 text-end">
          <dt className="text-[11px] text-[var(--tm-ink-secondary)]">
            {labels.price} ({labels.usd})
          </dt>
          <dd className="tm-mono flex flex-wrap items-baseline justify-end gap-x-2 text-sm font-semibold">
            <span dir="ltr">${candidate.price.toFixed(2)}</span>
            {changePercent !== null && (
              <span
                dir="ltr"
                className={cn(
                  "text-xs",
                  changePercent >= 0 ? "text-[var(--tm-positive)]" : "text-[var(--tm-danger)]",
                )}
              >
                {changePercent >= 0 ? "+" : ""}
                {changePercent.toFixed(2)}%
              </span>
            )}
          </dd>
        </dl>
      </header>

      <p className="wrap-anywhere text-[13px] leading-5 text-[var(--tm-ink-secondary)]">
        {candidate.thesis}
      </p>

      <dl className="grid grid-cols-2 gap-2">
        <div className="min-w-0 rounded-xl border border-[var(--tm-accent)]/30 bg-[var(--tm-accent-soft)] px-3 py-2.5">
          <dt className="text-xs font-medium text-[var(--tm-ink-secondary)]">{labels.entry}</dt>
          <dd className="mt-1 wrap-anywhere text-sm font-semibold leading-5">{candidate.entry}</dd>
        </div>
        <div className="min-w-0 rounded-xl border border-[var(--tm-danger)]/30 bg-[color-mix(in_srgb,var(--tm-danger)_8%,var(--tm-surface))] px-3 py-2.5">
          <dt className="text-xs font-medium text-[var(--tm-ink-secondary)]">{labels.invalidation}</dt>
          <dd className="mt-1 wrap-anywhere text-sm font-semibold leading-5">
            {candidate.invalidation}
          </dd>
        </div>
      </dl>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs leading-5">
        <div className="min-w-0">
          <dt className="text-[var(--tm-ink-secondary)]">{labels.catalyst}</dt>
          <dd className="wrap-anywhere">{candidate.catalyst ?? "—"}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-[var(--tm-ink-secondary)]">{labels.earnings}</dt>
          <dd>{candidate.earnings ? formatDate(candidate.earnings, locale) : "—"}</dd>
        </div>
        <div className="col-span-full min-w-0">
          <dt className="text-[var(--tm-ink-secondary)]">{labels.risk}</dt>
          <dd className="wrap-anywhere">{candidate.risk}</dd>
        </div>
      </dl>

      <section className="min-w-0 border-t border-[var(--tm-border)] pt-3">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
          <h4 className="text-xs font-semibold">{labels.contract}</h4>
          {contract && (
            <Badge
              variant="outline"
              className="rounded-full border-[var(--tm-border-strong)] text-[10px] text-[var(--tm-ink-secondary)]"
            >
              {labels[quoteStatusLabel[contract.quoteStatus]]}
            </Badge>
          )}
        </div>
        {contract ? (
          <div className="mt-2 grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] sm:gap-3">
            <div className="min-w-0 text-xs leading-5">
              <p className="tm-mono">
                {formatDate(contract.expiry, locale)} · ${contract.strike}
              </p>
              {contract.asOf && (
                <p className="text-[11px] text-[var(--tm-ink-secondary)]">
                  {labels.quote} ·{" "}
                  <time dateTime={contract.asOf}>
                    {formatDate(contract.asOf, locale, contract.asOf.includes("T"))}
                  </time>
                </p>
              )}
            </div>
            <dl className="grid min-w-0 grid-cols-3 gap-x-2 text-[11px] leading-5 sm:gap-x-3">
              <div>
                <dt className="text-[var(--tm-ink-secondary)]">{labels.bid}</dt>
                <dd className="tm-mono">{contract.bid ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-[var(--tm-ink-secondary)]">{labels.ask}</dt>
                <dd className="tm-mono">{contract.ask ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-[var(--tm-ink-secondary)]">
                  {labels.oi} / {labels.iv}
                </dt>
                <dd className="tm-mono wrap-anywhere">
                  {contract.openInterest ?? "—"} /{" "}
                  {contract.impliedVolatility === null ? "—" : `${contract.impliedVolatility}%`}
                </dd>
              </div>
            </dl>
          </div>
        ) : (
          <p className="mt-2 text-xs text-[var(--tm-ink-secondary)]">{labels.noContract}</p>
        )}
        {candidate.pillarIds.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {candidate.pillarIds.map((pillar) => (
              <li
                key={pillar}
                className="rounded-full border border-[var(--tm-border)] px-2 py-1 text-[10px] text-[var(--tm-ink-secondary)]"
              >
                {pillarLabel(pillar)}
              </li>
            ))}
          </ul>
        )}
        {candidate.sources.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1">
            {candidate.sources.map((source) => (
              <a
                key={`${source.label}-${source.url}`}
                href={source.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-w-0 items-center gap-1 wrap-anywhere text-[11px] text-[var(--tm-accent)] hover:underline"
              >
                {source.label}
                <ExternalLink className="size-3 shrink-0" aria-hidden="true" />
              </a>
            ))}
          </div>
        )}
      </section>
    </article>
  );
}

function TaskPromptDialog({ labels }: { labels: Labels }) {
  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "manual">("idle");

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();

    void fetch("/api/options-scan/prompt", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Task prompt unavailable");
        const text = await response.text();
        if (!controller.signal.aborted) setPrompt(text);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });

    return () => controller.abort();
  }, [open]);

  function changeOpen(value: boolean) {
    if (value) {
      setPrompt(null);
      setFailed(false);
      setCopyStatus("idle");
    }
    setOpen(value);
  }

  async function copyPrompt() {
    if (!prompt) return;
    try {
      await navigator.clipboard.writeText(prompt);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("manual");
    }
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="rounded-full border-[var(--tm-border-strong)] text-xs"
        >
          <FileText aria-hidden="true" />
          {labels.showPrompt}
        </Button>
      </DialogTrigger>
      <DialogContent className="w-[calc(100%-2rem)] max-w-3xl max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] rounded-xl p-4 sm:p-6">
        <DialogHeader className="pe-8 text-start sm:text-start">
          <DialogTitle>{labels.promptTitle}</DialogTitle>
          <DialogDescription>{labels.promptDescription}</DialogDescription>
        </DialogHeader>
        {prompt ? (
          <pre
            tabIndex={0}
            aria-label={labels.promptTitle}
            className="tm-mono min-h-0 min-w-0 max-h-[min(27rem,50dvh)] overflow-auto rounded-lg border border-[var(--tm-border)] bg-[var(--tm-mat)] p-3 wrap-anywhere whitespace-pre-wrap text-xs leading-relaxed text-[var(--tm-ink)]"
          >
            {prompt}
          </pre>
        ) : (
          <p role={failed ? "alert" : "status"} className="text-sm text-[var(--tm-ink-secondary)]">
            {failed ? labels.promptError : labels.promptLoading}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="outline" size="sm" disabled={!prompt} onClick={copyPrompt}>
            {copyStatus === "copied" ? <Check aria-hidden="true" /> : <Clipboard aria-hidden="true" />}
            {labels.prompt}
          </Button>
          <span role="status" className="text-xs text-[var(--tm-ink-secondary)]">
            {copyStatus === "copied" && labels.copied}
            {copyStatus === "manual" && labels.manualCopy}
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const horizons = ["twoWeeks", "oneMonth", "oneYear"] as const satisfies readonly OptionsScanHorizon[];
const sides = ["calls", "puts"] as const;

function ScanCandidates({
  report,
  direction,
  labels,
  locale,
  pillarLabel,
}: {
  report: OptionsScanReport;
  direction: "ltr" | "rtl";
  labels: Labels;
  locale: string;
  pillarLabel: (id: RiskScoreComponent["id"]) => string;
}) {
  const [side, setSide] = useState<"calls" | "puts">("calls");

  return (
    <Tabs dir={direction} defaultValue="twoWeeks">
      <TabsList
        aria-label={labels.horizons}
        className="h-auto max-w-full flex-wrap justify-start rounded-xl bg-[var(--tm-mat)]"
      >
        {horizons.map((horizon) => (
          <TabsTrigger key={horizon} value={horizon} className="min-h-8 rounded-lg">
            {labels[horizon]}
          </TabsTrigger>
        ))}
      </TabsList>
      {horizons.map((horizon) => {
        const lists = getOptionsScanHorizon(report, horizon);
        return (
          <TabsContent key={horizon} value={horizon} className="mt-4">
            {lists ? (
              <Tabs
                dir={direction}
                value={side}
                onValueChange={(value) => setSide(value === "puts" ? "puts" : "calls")}
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-xl font-semibold tracking-[-0.025em] text-[var(--tm-ink)]">
                    {side === "calls" ? labels.callSetup : labels.putSetup} ({lists[side].length})
                  </h2>
                  <TabsList aria-label={labels.report} className="h-10 rounded-full bg-[var(--tm-mat)]">
                    {sides.map((direction) => (
                      <TabsTrigger key={direction} value={direction} className="rounded-full">
                        {labels[direction]}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </div>
                {sides.map((direction) => (
                  <TabsContent key={direction} value={direction} className="options-card-list">
                    {lists[direction].length > 0 ? (
                      <div className="options-card-grid">
                        {lists[direction].map((candidate, index) => (
                          <CandidateCard
                            key={candidate.ticker}
                            candidate={candidate}
                            rank={index + 1}
                            side={direction === "calls" ? "call" : "put"}
                            labels={labels}
                            locale={locale}
                            pillarLabel={pillarLabel}
                          />
                        ))}
                      </div>
                    ) : (
                      <p className="rounded-xl border border-dashed border-[var(--tm-border)] p-4 text-sm text-[var(--tm-ink-secondary)]">
                        {labels.empty}
                      </p>
                    )}
                  </TabsContent>
                ))}
              </Tabs>
            ) : (
              <p className="rounded-xl border border-dashed border-[var(--tm-border)] p-4 text-sm text-[var(--tm-ink-secondary)]">
                {labels.horizonUnavailable}
              </p>
            )}
          </TabsContent>
        );
      })}
    </Tabs>
  );
}

export function OptionsScanWorkspace({ direction }: { direction: "ltr" | "rtl" }) {
  const { locale, t } = useI18n();
  const labels = copy[locale];
  const [state, setState] = useState<OptionsScanFeed | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  useAutoRefresh(() => setAttempt((previous) => previous + 1));

  useEffect(() => {
    const controller = new AbortController();
    const options = { cache: "no-store", signal: controller.signal } as const;

    void fetch("/api/options-scan", options)
      .then(async (response) => {
        if (!response.ok) throw new Error("Options scan unavailable");
        const report = (await response.json()) as OptionsScanFeed;
        if (controller.signal.aborted) return;
        setState(report);
        setStatus("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus("error");
      });

    return () => controller.abort();
  }, [attempt]);

  const report = state?.report;
  const regime = report?.macro?.score != null ? report.macro.zone : "unavailable";
  const watchlistOnly = getOptionsScanPosture(
    report?.macro ?? null,
    report?.generatedAt ? new Date(report.generatedAt) : undefined,
  ) === "watchlist";
  const pillarLabel = (id: RiskScoreComponent["id"]) => t(`pillar.${id}`);

  return (
    <>
      <section className="border-b border-dashed border-[var(--tm-dashed)] px-5 py-8 sm:px-8 lg:px-12 lg:py-10">
        <div className="mb-5">
          <TaskPromptDialog labels={labels} />
        </div>
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="tm-mono mb-2 inline-flex items-center gap-2 text-[10.5px] font-medium uppercase tracking-[0.12em] text-[var(--tm-ink-muted)]">
              <span className="eyebrow-dot" aria-hidden="true" />
              {labels.report}
            </p>
            <h1 className="font-display text-4xl font-semibold tracking-[-0.04em] text-[var(--tm-ink)] sm:text-5xl">
              {labels.title}
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-[var(--tm-ink-secondary)]">
              {labels.subtitle}
            </p>
          </div>
        </div>
      </section>
      <div className="space-y-6 px-5 py-7 sm:px-8 lg:px-12 lg:py-9">
        {status === "loading" && (
          <div
            role="status"
            className="rounded-2xl border border-[var(--tm-border)] bg-[var(--tm-surface)] p-8 text-center text-sm text-[var(--tm-ink-secondary)]"
          >
            {labels.loading}
          </div>
        )}
        {status === "error" && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--tm-danger)]/35 bg-[var(--tm-danger)]/10 p-5 text-sm"
          >
            <span className="flex items-center gap-2 text-[var(--tm-danger)]">
              <TriangleAlert className="size-4" />
              {labels.error}
            </span>
          </div>
        )}
        {status === "ready" && !report && (
          <div className="rounded-2xl border border-dashed border-[var(--tm-border-strong)] p-8 text-center">
            <p className="font-medium text-[var(--tm-ink)]">{labels.noReport}</p>
            <p className="mt-2 text-sm text-[var(--tm-ink-muted)]">{labels.noReportHelp}</p>
          </div>
        )}
        {report && (
          <>
            <Card className="rounded-2xl border-[var(--tm-border)] bg-[var(--tm-surface)] shadow-none">
              <CardContent className="p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className="rounded-full border border-[var(--tm-positive)] bg-transparent text-[var(--tm-positive)]">
                    <CalendarClock className="mr-1 size-3" aria-hidden="true" />
                    {labels.published}
                  </Badge>
                  {state?.stale && (
                    <Badge
                      variant="outline"
                      className="rounded-full border-[var(--tm-warning)] text-[var(--tm-warning)]"
                    >
                      {labels.stale}
                    </Badge>
                  )}
                  <span className="tm-mono text-[10px] text-[var(--tm-ink-muted)]">
                    {labels.refreshed} {formatDate(report.reportDate, locale)}
                  </span>
                  {state?.publicationAvailable === false && (
                    <span className="text-[11px] text-[var(--tm-ink-muted)]">
                      {labels.publicationDisabled}
                    </span>
                  )}
                </div>
                <p className="mt-4 text-[15px] leading-6 text-[var(--tm-ink)]">{report.summary}</p>
                <div className="mt-4 flex flex-wrap gap-4 text-xs text-[var(--tm-ink-muted)]">
                  <span>
                    {report.kind === "next-session" ? labels.nextSession : labels.session}{" "}
                    <strong className="font-medium text-[var(--tm-ink)]">
                      {formatDate(report.sessionDate, locale)}
                    </strong>
                  </span>
                  {report.generatedAt && (
                    <time dateTime={report.generatedAt}>
                      {labels.asOf} {formatDate(report.generatedAt, locale, true)}
                    </time>
                  )}
                </div>
                <div className="mt-4 border-t border-[var(--tm-border)] pt-3 text-xs text-[var(--tm-ink-secondary)]">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <span className="font-medium text-[var(--tm-ink)]">{labels.reportRegime}</span>
                    <Badge
                      variant="outline"
                      className="rounded-full"
                      style={regimeBadgeStyle[regime]}
                    >
                      {regime === "unavailable" ? labels.watchlist : t(`risk.zone.${regime}`)}
                    </Badge>
                    <span>
                      {report.macro
                        ? `${labels.score} ${report.macro.score ?? "—"} · ${labels.coverage} ${
                            report.macro.coverage
                          }%`
                        : labels.noMacroSnapshot}
                    </span>
                    {watchlistOnly && regime !== "unavailable" && (
                      <span>{labels.watchlist}</span>
                    )}
                  </div>
                  {report.macro && (
                    <details className="mt-2">
                      <summary className="cursor-pointer">{labels.pillars}</summary>
                      <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-9">
                        {report.macro.components.map((component) => (
                          <div key={component.id}>
                            <dt>{pillarLabel(component.id)}</dt>
                            <dd className="tm-mono text-[var(--tm-ink)]">
                              {component.score ?? "—"}
                              {component.observationDate && (
                                <time dateTime={component.observationDate} className="block text-[10px] text-[var(--tm-ink-secondary)]">
                                  {formatDate(component.observationDate, locale)}
                                </time>
                              )}
                            </dd>
                          </div>
                        ))}
                      </dl>
                      <time className="mt-2 block" dateTime={report.macro.generatedAt}>
                        {labels.asOf} {formatDate(report.macro.generatedAt, locale, true)}
                      </time>
                    </details>
                  )}
                </div>
              </CardContent>
            </Card>
            <ScanCandidates
              report={report}
              direction={direction}
              labels={labels}
              locale={locale}
              pillarLabel={pillarLabel}
            />
            <footer className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 border-t border-dashed border-[var(--tm-border)] pt-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--tm-ink-secondary)]">
                <span>{labels.sources}</span>
                {report.sources.map((source) => (
                  <a
                    key={`${source.label}-${source.url}`}
                    href={source.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[var(--tm-accent)] hover:underline"
                  >
                    {source.label}
                    <ExternalLink className="size-3" />
                  </a>
                ))}
              </div>
              <p className="text-xs text-[var(--tm-ink-secondary)]">{labels.disclaimer}</p>
            </footer>
          </>
        )}
      </div>
    </>
  );
}
