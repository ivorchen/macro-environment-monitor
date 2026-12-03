import { loadCachedProvider, type IndicatorDataCache } from "./cache";

export type FundFlowWeek = {
  weekEnding: string;
  domestic: number | null;
  world: number | null;
  bonds: number | null;
  etfDomestic: number | null;
  mutualDomestic: number | null;
};

export type FundFlowsResponse = {
  status: "available" | "stale" | "unavailable";
  generatedAt: string;
  weeks: FundFlowWeek[];
};

export type FundFlowTrailingSums = {
  domestic: number | null;
  etfDomestic: number | null;
  mutualDomestic: number | null;
};

function consecutiveWeeks(weeks: readonly FundFlowWeek[]) {
  if (weeks.length !== 4) return false;
  const times = weeks.map((week) => Date.parse(`${week.weekEnding}T00:00:00Z`));
  for (let index = 1; index < times.length; index += 1) {
    const gapDays = Math.round((times[index] - times[index - 1]) / 86_400_000);
    if (gapDays < 5 || gapDays > 9) return false;
  }
  const spanDays = Math.round((times[3] - times[0]) / 86_400_000);
  return spanDays >= 19 && spanDays <= 23;
}

export function trailingFourWeekSums(weeks: readonly FundFlowWeek[]): FundFlowTrailingSums | null {
  const lastFour = weeks.slice(-4);
  if (!consecutiveWeeks(lastFour)) return null;
  const sum = (key: keyof FundFlowTrailingSums) => {
    const values = lastFour.map((week) => week[key]);
    return values.every((value): value is number => value !== null) ? values.reduce((running, value) => running + value, 0) : null;
  };
  return { domestic: sum("domestic"), etfDomestic: sum("etfDomestic"), mutualDomestic: sum("mutualDomestic") };
}

type ParsedWeek = { weekEnding: string; domestic: number | null; world: number | null; bonds: number | null };

const ICI_MUTUAL_URL = "https://www.ici.org/research/stats/flows";
const ICI_ETF_URL = "https://www.ici.org/research/stats/etf_flows";
const ICI_COMBINED_URL = "https://www.ici.org/research/stats/combined_flows";
const MAX_WEEKS = 13;
const STALE_AFTER_DAYS = 14;

function dateFrom(value: string): string | null {
  const match = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(value.trim());
  if (!match) return null;
  const [, month, day, year] = match;
  const date = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  const timestamp = Date.parse(`${date}T00:00:00Z`);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().startsWith(date) ? date : null;
}

function numberFrom(value: string): number | null {
  const raw = value.trim();
  const signed = raw.startsWith("(") && raw.endsWith(")") ? "-" + raw.slice(1, -1) : raw;
  if (!/^[+-]?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(signed)) return null;
  const number = Number(signed.replaceAll(",", ""));
  return Number.isFinite(number) ? number : null;
}

function textFromHtml(value: string) {
  return value
    .replaceAll(/<[^>]*>/g, " ")
    .replaceAll(/&nbsp;|&#160;/gi, " ")
    .replaceAll(/&amp;/gi, "&")
    .replaceAll(/&#8211;|&ndash;/gi, "-")
    .replaceAll(/&#8212;|&mdash;/gi, "-")
    .replaceAll(/&#39;|&apos;/gi, "'")
    .replaceAll(/&quot;/gi, '"')
    .replaceAll(/\s+/g, " ")
    .trim();
}

function label(value: string) {
  return value.toLowerCase().replaceAll(/[^a-z]/g, "");
}

/** ICI publishes observation weeks in columns and fund categories in rows. */
export function parseIciFlowTable(body: string): ParsedWeek[] {
  for (const [table] of body.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)) {
    const rows = Array.from(table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi), ([, row]) =>
      Array.from(row.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi), ([, cell]) => textFromHtml(cell)),
    );
    const header = rows.find(cells => cells.slice(1).some(cell => dateFrom(cell)));
    const categories = new Map(rows.map(cells => [label(cells[0] ?? ""), cells]));
    if (!header || !categories.has("domestic") || !categories.has("world")) continue;
    const weeks = new Map<string, ParsedWeek>();
    header.forEach((cell, index) => {
      const weekEnding = dateFrom(cell);
      if (!weekEnding) return;
      const domestic = numberFrom(categories.get("domestic")?.[index] ?? "");
      const world = numberFrom(categories.get("world")?.[index] ?? "");
      const bonds = numberFrom((categories.get("bond") ?? categories.get("totalbond"))?.[index] ?? "");
      if (domestic !== null || world !== null || bonds !== null) {
        weeks.set(weekEnding, { weekEnding, domestic, world, bonds });
      }
    });
    return [...weeks.values()].sort((a, b) => a.weekEnding.localeCompare(b.weekEnding));
  }
  return [];
}

async function fetchCurrent(fetcher: typeof fetch): Promise<{ combined: ParsedWeek[]; mutual: ParsedWeek[]; etf: ParsedWeek[] }> {
  const fetchPage = async (url: string) => {
    const response = await fetcher(url, {
      headers: { Accept: "text/html" },
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) throw new Error(`ICI returned ${response.status}.`);
    return parseIciFlowTable(await response.text());
  };
  const results = await Promise.allSettled([fetchPage(ICI_COMBINED_URL), fetchPage(ICI_MUTUAL_URL), fetchPage(ICI_ETF_URL)]);
  const [combinedResult, mutualResult, etfResult] = results;
  const combined = combinedResult.status === "fulfilled" ? combinedResult.value : [];
  const mutual = mutualResult.status === "fulfilled" ? mutualResult.value : [];
  const etf = etfResult.status === "fulfilled" ? etfResult.value : [];
  return { combined, mutual, etf };
}

const FLOW_FIELDS = ["domestic", "world", "bonds", "mutualDomestic", "etfDomestic"] as const;

const legacyWeekKey = (date: string) => `fund-flows:ici:week:${date}:v1`;
const archivedFieldKey = (date: string, field: typeof FLOW_FIELDS[number]) =>
  `fund-flows:ici:week:${date}:v2:${field}`;

async function archiveWeek(
  cache: IndicatorDataCache,
  date: string,
  observed?: FundFlowWeek,
  archived?: Map<string, unknown>,
) {
  const read = async <T>(key: string) => archived
    ? (archived.get(key) as T | undefined) ?? null
    : cache.get<T>(key);
  let legacyPromise: Promise<FundFlowWeek | null> | null = null;
  const loadLegacy = () => {
    legacyPromise ??= read<FundFlowWeek>(legacyWeekKey(date));
    return legacyPromise;
  };
  const result: FundFlowWeek = {
    weekEnding: date, domestic: null, world: null, bonds: null, mutualDomestic: null, etfDomestic: null,
  };
  await Promise.all(FLOW_FIELDS.map(async (field) => {
    const key = archivedFieldKey(date, field);
    const value = observed?.[field];
    if (value != null) {
      result[field] = value;
      if (!archived || archived.get(key) !== value) await cache.set(key, value, 120 * 86_400);
    } else {
      const stored = await read<number>(key);
      result[field] = stored ?? (await loadLegacy())?.[field] ?? null;
    }
  }));
  return result;
}

async function loadFundFlowsUncached(now: Date, fetcher: typeof fetch, cache?: IndicatorDataCache): Promise<FundFlowsResponse> {
  try {
    const current = await fetchCurrent(fetcher);
    const etfByDate = new Map(current.etf.map((row) => [row.weekEnding, row]));
    const mutualByDate = new Map(current.mutual.map((row) => [row.weekEnding, row]));
    let weeks = current.combined.map((row) => ({
      weekEnding: row.weekEnding,
      domestic: row.domestic,
      world: row.world,
      bonds: row.bonds,
      mutualDomestic: mutualByDate.get(row.weekEnding)?.domestic ?? null,
      etfDomestic: etfByDate.get(row.weekEnding)?.domestic ?? null,
    })).slice(-MAX_WEEKS);
    const latestWeek = weeks.at(-1);
    if (!latestWeek) return { status: "unavailable", generatedAt: now.toISOString(), weeks: [] };
    if (cache) {
      const end = Date.parse(latestWeek.weekEnding);
      const earlierDates = Array.from({ length: MAX_WEEKS - 1 }, (_, i) =>
        new Date(end - (i + 1) * 7 * 86_400_000).toISOString().slice(0, 10),
      ).filter(date => date < weeks[0].weekEnding);
      const dates = [...earlierDates, ...weeks.map(week => week.weekEnding)];
      const observed = new Map(weeks.map(week => [week.weekEnding, week]));
      const keys = dates.flatMap(date => {
        const fields = FLOW_FIELDS.map(field => archivedFieldKey(date, field));
        return FLOW_FIELDS.some(field => observed.get(date)?.[field] == null)
          ? [legacyWeekKey(date), ...fields]
          : fields;
      });
      const archived = await cache.getMany?.(keys);
      const history = await Promise.all(earlierDates.map(date => archiveWeek(cache, date, undefined, archived)));
      weeks = await Promise.all(weeks.map(week => archiveWeek(cache, week.weekEnding, week, archived)));
      weeks = [...history.filter(week => FLOW_FIELDS.some(field => week[field] !== null)), ...weeks]
        .sort((a, b) => a.weekEnding.localeCompare(b.weekEnding));
    }
    weeks = weeks.slice(-MAX_WEEKS);
    const latest = Date.parse(`${weeks.at(-1)!.weekEnding}T00:00:00Z`);
    const status = Date.parse(now.toISOString().slice(0, 10)) - latest > STALE_AFTER_DAYS * 24 * 60 * 60 * 1_000 ? "stale" : "available";
    return { status, generatedAt: now.toISOString(), weeks };
  } catch {
    return { status: "unavailable", generatedAt: now.toISOString(), weeks: [] };
  }
}

export async function loadFundFlows(options: {
  cache?: IndicatorDataCache;
  fetcher?: typeof fetch;
  now?: Date;
} = {}): Promise<FundFlowsResponse> {
  const now = options.now ?? new Date();
  const result = await loadCachedProvider({
    cache: options.cache,
    cacheKey: "fund-flows:ici:v1",
    ttlSeconds: 6 * 60 * 60,
    lastKnownTtlSeconds: STALE_AFTER_DAYS * 86_400,
    loader: () => loadFundFlowsUncached(now, options.fetcher ?? fetch, options.cache),
    shouldCache: hasCompleteLatestWeek,
  });
  return result.lastKnown ? { ...result.value, status: "stale" } : result.value;
}

export function hasCompleteLatestWeek(response: FundFlowsResponse) {
  const latest = response.weeks.at(-1);
  return !!latest && [latest.domestic, latest.world, latest.bonds, latest.etfDomestic, latest.mutualDomestic]
    .every(value => value !== null);
}
