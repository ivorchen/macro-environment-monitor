import { loadCachedProvider, type IndicatorDataCache } from "./cache";
import { loadFundFlows, type FundFlowsResponse } from "./fund-flows";
import { fetchNasdaqEtfHistory, type NasdaqPrice } from "./adapters/nasdaq";

export type FlowBreadthPoint = {
  weekEnding: string;
  domesticFlow: number | null;
  priceStartDate: string | null;
  priceEndDate: string | null;
  rspSpyReturnPct: number | null;
};

export type FlowBreadthResponse = {
  status: "available" | "stale" | "unavailable";
  generatedAt: string;
  points: FlowBreadthPoint[];
  source: {
    flows: "ICI";
    prices: "Nasdaq public ETF history";
  };
  errorMessage?: string;
};

function commonPrices(rsp: NasdaqPrice[], spy: NasdaqPrice[]) {
  const spyByDate = new Map(spy.map((row) => [row.date, row.close]));
  return rsp
    .filter((row) => spyByDate.has(row.date) && row.close > 0 && spyByDate.get(row.date)! > 0)
    .map((row) => ({ date: row.date, rsp: row.close, spy: spyByDate.get(row.date)! }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Aligns each ICI Wednesday release to the last common RSP/SPY session on or before it. */
export function alignFlowBreadth(
  flows: FundFlowsResponse,
  rsp: NasdaqPrice[],
  spy: NasdaqPrice[],
): FlowBreadthPoint[] {
  const common = commonPrices(rsp, spy);
  return flows.weeks.map((week) => {
    const end = common.filter((row) => row.date <= week.weekEnding).at(-1);
    const target = Date.parse(`${week.weekEnding}T00:00:00Z`) - 7 * 86_400_000;
    const targetDate = new Date(target).toISOString().slice(0, 10);
    // A holiday can move the close back a few sessions, but never bridge a data gap.
    const start = common.filter((row) => row.date <= targetDate && Date.parse(`${targetDate}T00:00:00Z`) - Date.parse(`${row.date}T00:00:00Z`) <= 4 * 86_400_000).at(-1);
    const relative = start && end && start.rsp !== 0 && start.spy !== 0
      ? ((end.rsp / start.rsp) / (end.spy / start.spy) - 1) * 100
      : null;
    return {
      weekEnding: week.weekEnding,
      domesticFlow: week.domestic,
      priceStartDate: start?.date ?? null,
      priceEndDate: end?.date ?? null,
      rspSpyReturnPct: relative,
    };
  });
}

async function loadUncached(now: Date, fetcher: typeof fetch, cache?: IndicatorDataCache): Promise<FlowBreadthResponse> {
  const flows = await loadFundFlows({ cache, fetcher, now });
  if (flows.status === "unavailable" || flows.weeks.length < 2) {
    return { status: "unavailable", generatedAt: now.toISOString(), points: [], source: { flows: "ICI", prices: "Nasdaq public ETF history" }, errorMessage: "ICI weekly flows are unavailable or incomplete." };
  }
  try {
    const [rsp, spy] = await Promise.all([
      fetchNasdaqEtfHistory("RSP", { fetcher, now }),
      fetchNasdaqEtfHistory("SPY", { fetcher, now }),
    ]);
    const points = alignFlowBreadth(flows, rsp, spy).slice(-13);
    if (!points.some((point) => point.rspSpyReturnPct !== null)) {
      return { status: "unavailable", generatedAt: now.toISOString(), points: [], source: { flows: "ICI", prices: "Nasdaq public ETF history" }, errorMessage: "No common RSP/SPY sessions match the ICI flow weeks." };
    }
    return { status: flows.status === "stale" ? "stale" : "available", generatedAt: now.toISOString(), points, source: { flows: "ICI", prices: "Nasdaq public ETF history" } };
  } catch (error) {
    return { status: "unavailable", generatedAt: now.toISOString(), points: [], source: { flows: "ICI", prices: "Nasdaq public ETF history" }, errorMessage: error instanceof Error ? error.message : "Nasdaq ETF history failed." };
  }
}

export async function loadFlowBreadth(options: { cache?: IndicatorDataCache; fetcher?: typeof fetch; now?: Date } = {}): Promise<FlowBreadthResponse> {
  const now = options.now ?? new Date();
  return (await loadCachedProvider({
    cache: options.cache,
    cacheKey: "flow-breadth:ici-rsp-spy:v1",
    ttlSeconds: 6 * 60 * 60,
    loader: () => loadUncached(now, options.fetcher ?? fetch, options.cache),
    shouldCache: (value) => value.points.length > 0,
  })).value;
}
