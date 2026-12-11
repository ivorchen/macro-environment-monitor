import type { RiskScoreComponent, RiskScoreResponse, WeeklyRiskBaseline } from "./risk-score";

export const OPTIONS_SCAN_TIME_ZONE = "America/Toronto";
export const OPTIONS_SCAN_DRIVE_FOLDER_ID = "13mJiHcbYoZayOJDjBxEske-DpRa8nQ8t";
export const OPTIONS_SCAN_FILE_PREFIX = "options-scan";
export const OPTIONS_SCAN_MIN_COVERAGE = 75;
export const OPTIONS_SCAN_AGGRESSIVE_ABOVE = 60;
export const OPTIONS_SCAN_DEFENSIVE_AT_MOST = 40;
export const OPTIONS_SCAN_WEAK_PILLAR_AT_MOST = 40;
export const OPTIONS_SCAN_MAX_ADVERSE_PILLARS = 2;
export const OPTIONS_SCAN_CONTEXT_MAX_AGE_MS = 36 * 60 * 60 * 1_000;
export const OPTIONS_SCAN_MAX_BYTES = 256 * 1024;

const pillarIds = [
  "liquidity", "rates", "inflation", "labor", "credit", "breadth", "growth", "earnings", "positioning",
] as const satisfies readonly RiskScoreComponent["id"][];
const confirmationPillars = new Set<RiskScoreComponent["id"]>(["liquidity", "credit", "breadth"]);

type ScanSource = { label: string; url: string };
type QuoteStatus = "current" | "delayed" | "prior-session" | "unverified";

export type OptionsScanCandidate = {
  ticker: string;
  price: number;
  changePercent: number | null;
  asOf: string;
  thesis: string;
  catalyst: string | null;
  entry: string;
  invalidation: string;
  risk: string;
  earnings: string | null;
  pillarIds: RiskScoreComponent["id"][];
  contract: {
    expiry: string;
    strike: number;
    asOf: string | null;
    quoteStatus: QuoteStatus;
    bid: number | null;
    ask: number | null;
    openInterest: number | null;
    impliedVolatility: number | null;
  } | null;
  sources: ScanSource[];
};

export type OptionsScanReport = {
  version: 1;
  reportDate: string;
  sessionDate: string;
  generatedAt: string | null;
  kind: "premarket" | "next-session";
  macro: RiskScoreResponse | null;
  summary: string;
  calls: OptionsScanCandidate[];
  puts: OptionsScanCandidate[];
  horizons?: {
    oneMonth: { calls: OptionsScanCandidate[]; puts: OptionsScanCandidate[] };
    oneYear: { calls: OptionsScanCandidate[]; puts: OptionsScanCandidate[] };
  };
  sources: ScanSource[];
};

export type OptionsScanHorizon = "twoWeeks" | "oneMonth" | "oneYear";

export type OptionsScanFeed = {
  report: OptionsScanReport | null;
  source: "published" | "unavailable";
  stale: boolean;
  publicationAvailable: boolean;
};

export type OptionsScanPosture = "aggressive" | "cautious" | "defensive" | "watchlist";

export function optionsScanDate(date: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: OPTIONS_SCAN_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit",
  }).format(date);
}

export function getOptionsScanPosture(
  risk: RiskScoreResponse | null,
  now = new Date(),
): OptionsScanPosture {
  const age = risk ? now.getTime() - Date.parse(risk.generatedAt) : NaN;
  if (!risk || risk.score === null || risk.includesLastKnownInputs || risk.coverage < OPTIONS_SCAN_MIN_COVERAGE
    || !Number.isFinite(age) || age < -5 * 60_000 || age > OPTIONS_SCAN_CONTEXT_MAX_AGE_MS) return "watchlist";
  if (risk.score <= OPTIONS_SCAN_DEFENSIVE_AT_MOST) return "defensive";
  if (risk.score <= OPTIONS_SCAN_AGGRESSIVE_ABOVE) return "cautious";

  const adverse = risk.components.filter((pillar) => pillar.score === null || pillar.score <= OPTIONS_SCAN_WEAK_PILLAR_AT_MOST);
  if (adverse.length > OPTIONS_SCAN_MAX_ADVERSE_PILLARS
    || adverse.some((pillar) => confirmationPillars.has(pillar.id))
    || [...confirmationPillars].some((id) => !risk.components.some((pillar) => pillar.id === id))) return "cautious";
  return "aggressive";
}

export function isOptionsScanStale(report: OptionsScanReport, now: Date) {
  return report.generatedAt === null || report.sessionDate < optionsScanDate(now)
    || now.getTime() - Date.parse(report.generatedAt) > OPTIONS_SCAN_CONTEXT_MAX_AGE_MS;
}

export class OptionsScanValidationError extends Error {}

function invalid(field: string, requirement: string): never {
  throw new OptionsScanValidationError(`${field} ${requirement}.`);
}

function record(value: unknown, field: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) invalid(field, "must be an object");
  return value as Record<string, unknown>;
}

function list(value: unknown, field: string, max: number): unknown[] {
  if (!Array.isArray(value) || value.length > max) invalid(field, `must be an array of at most ${max} items`);
  return value;
}

function choice<T extends string>(value: unknown, choices: readonly T[], field: string) {
  const match = choices.find((item) => item === value);
  return match ?? invalid(field, "is not recognized");
}

function string(value: unknown, field: string, max = 300) {
  if (typeof value !== "string" || !value.trim() || value.length > max) {
    invalid(field, `must be non-empty text of at most ${max} characters`);
  }
  return value.trim();
}

function nullable<T>(value: unknown, parse: (value: unknown) => T): T | null {
  return value === null ? null : parse(value);
}

function number(value: unknown, field: string, min = 0, max = Number.MAX_SAFE_INTEGER) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) {
    invalid(field, "must be a number in range");
  }
  return value;
}

function count(value: unknown, field: string, max = Number.MAX_SAFE_INTEGER) {
  const parsed = number(value, field, 0, max);
  return Number.isInteger(parsed) ? parsed : invalid(field, "must be an integer");
}

function date(value: unknown, field: string) {
  const input = string(value, field, 10);
  const parsed = Date.parse(input);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input) || !Number.isFinite(parsed)
    || new Date(parsed).toISOString().slice(0, 10) !== input) invalid(field, "must be a valid YYYY-MM-DD date");
  return input;
}

function timestamp(value: unknown, field: string) {
  const input = string(value, field, 40);
  const parsed = Date.parse(input);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(input)
    || !Number.isFinite(parsed)) invalid(field, "must be an ISO timestamp with time zone and seconds");
  date(input.slice(0, 10), field);
  return new Date(parsed).toISOString();
}

function sources(value: unknown, field: string): ScanSource[] {
  return list(value, field, 12).map((item, index) => {
    const path = `${field}[${index}]`;
    const raw = record(item, path);
    const label = string(raw.label, `${path}.label`, 120);
    const url = string(raw.url, `${path}.url`, 2_048);
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      invalid(`${path}.url`, "must be an absolute HTTPS URL");
    }
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) {
      invalid(`${path}.url`, "must be an HTTPS URL without credentials");
    }
    return { label, url: parsed.href };
  });
}

function parseWeeklyBaseline(value: unknown): WeeklyRiskBaseline {
  const baseline = record(value, "macro.weeklyBaseline");
  const rawPillars = record(baseline.pillars, "macro.weeklyBaseline.pillars");
  const pillars: WeeklyRiskBaseline["pillars"] = {};
  for (const id of pillarIds) {
    if (id in rawPillars) pillars[id] = nullable(rawPillars[id], (item) => number(item, `weeklyBaseline.pillars.${id}`, 0, 100));
  }
  return {
    weekEndDate: date(baseline.weekEndDate, "macro.weeklyBaseline.weekEndDate"),
    score: nullable(baseline.score, (item) => number(item, "macro.weeklyBaseline.score", 0, 100)),
    pillars,
  };
}

function parseMacro(value: unknown): RiskScoreResponse {
  const raw = record(value, "macro");
  const components = list(raw.components, "macro.components", pillarIds.length).map((entry, index) => {
    const field = `macro.components[${index}]`;
    const item = record(entry, field);
    const inputsExpected = count(item.inputsExpected, `${field}.inputsExpected`, 16);
    const score = nullable(item.score, (value) => number(value, `${field}.score`, 0, 100));
    const inputsUsed = count(item.inputsUsed, `${field}.inputsUsed`, inputsExpected);
    if ((inputsUsed === 0) !== (score === null)) invalid(field, "must pair a missing score with zero inputs used");
    return {
      id: choice(item.id, pillarIds, `${field}.id`),
      weight: number(item.weight, `${field}.weight`, 0, 100),
      score,
      contribution: nullable(item.contribution, (value) => number(value, `${field}.contribution`, 0, 100)),
      observationDate: nullable(item.observationDate, (value) => date(value, `${field}.observationDate`)),
      inputsUsed,
      inputsExpected,
      rationale: string(item.rationale, `${field}.rationale`, 500),
    };
  });
  if (new Set(components.map((item) => item.id)).size !== pillarIds.length) {
    invalid("macro.components", "must contain exactly one of each of the nine pillars");
  }
  return {
    generatedAt: timestamp(raw.generatedAt, "macro.generatedAt"),
    methodologyVersion: choice(raw.methodologyVersion, ["macro-risk-v2-alpha"], "macro.methodologyVersion"),
    score: nullable(raw.score, (value) => number(value, "macro.score", 0, 100)),
    zone: choice(raw.zone, ["defensive", "cautious", "mixed", "supportive", "euphoric", "unavailable"], "macro.zone"),
    coverage: number(raw.coverage, "macro.coverage", 0, 100),
    ...(raw.includesLastKnownInputs === true ? { includesLastKnownInputs: true } : {}),
    ...(raw.weeklyBaseline === undefined ? {} : { weeklyBaseline: parseWeeklyBaseline(raw.weeklyBaseline) }),
    components,
  };
}

function parseContract(
  value: unknown,
  field: string,
  sessionDate: string,
  referenceTime: string | null,
): NonNullable<OptionsScanCandidate["contract"]> {
  const raw = record(value, field);
  const quoteStatus = choice(raw.quoteStatus, ["current", "delayed", "prior-session", "unverified"], `${field}.quoteStatus`);
  const asOf = nullable(raw.asOf, (value) => typeof value === "string" && value.length === 10
    ? date(value, `${field}.asOf`) : timestamp(value, `${field}.asOf`));
  const bid = nullable(raw.bid, (value) => number(value, `${field}.bid`));
  const ask = nullable(raw.ask, (value) => number(value, `${field}.ask`, 0.00001));
  const openInterest = nullable(raw.openInterest, (value) => count(value, `${field}.openInterest`));
  const impliedVolatility = nullable(raw.impliedVolatility, (value) => number(value, `${field}.impliedVolatility`));
  if (!asOf && (quoteStatus !== "unverified" || [bid, ask, openInterest, impliedVolatility].some((value) => value !== null))) {
    invalid(`${field}.asOf`, "is required for quote or liquidity observations");
  }
  if (bid !== null && ask !== null && bid > ask) invalid(field, "has a crossed bid and ask");
  if (asOf) {
    const snapshotDate = asOf.length === 10 ? asOf : optionsScanDate(new Date(asOf));
    if ((quoteStatus === "current" || quoteStatus === "delayed") && (asOf.length === 10 || snapshotDate !== sessionDate)) {
      invalid(field, "must include a timestamp from the target session for current or delayed quotes");
    }
    if (quoteStatus === "prior-session" && snapshotDate >= sessionDate) {
      invalid(field, "must use an earlier session date for prior-session quotes");
    }
    if (referenceTime && (snapshotDate > optionsScanDate(new Date(referenceTime))
      || (asOf.length > 10 && asOf > referenceTime))) invalid(field, "has observations after the report timestamp");
  }
  const expiry = date(raw.expiry, `${field}.expiry`);
  if (expiry <= sessionDate) invalid(`${field}.expiry`, "must follow the target session");
  return {
    expiry, strike: number(raw.strike, `${field}.strike`, 0.00001),
    asOf, quoteStatus, bid, ask, openInterest, impliedVolatility,
  };
}

function parseSide(value: unknown, side: string, session: string, generatedAt: string | null) {
  const seen = new Set<string>();
  return list(value, side, 10).map((raw, index): OptionsScanCandidate => {
    const field = `${side}[${index}]`;
    const item = record(raw, field);
    const ticker = string(item.ticker, `${field}.ticker`, 12);
    if (!/^[A-Z][A-Z0-9.\-]{0,11}$/.test(ticker) || seen.has(ticker)) invalid(`${field}.ticker`, "must be a distinct U.S. ticker on its side");
    seen.add(ticker);
    const asOf = timestamp(item.asOf, `${field}.asOf`);
    if (generatedAt && asOf > generatedAt) invalid(`${field}.asOf`, "must be at or before the report timestamp");
    const citations = sources(item.sources, `${field}.sources`);
    if (generatedAt && citations.length === 0) invalid(`${field}.sources`, "must cite at least one source");
    return {
      ticker,
      price: number(item.price, `${field}.price`, 0.00001),
      changePercent: nullable(item.changePercent, (value) => number(value, `${field}.changePercent`, -100)),
      asOf,
      thesis: string(item.thesis, `${field}.thesis`, 700),
      catalyst: nullable(item.catalyst, (value) => string(value, `${field}.catalyst`, 350)),
      entry: string(item.entry, `${field}.entry`, 250),
      invalidation: string(item.invalidation, `${field}.invalidation`, 250),
      risk: string(item.risk, `${field}.risk`, 500),
      earnings: nullable(item.earnings, (value) => date(value, `${field}.earnings`)),
      pillarIds: [...new Set(list(item.pillarIds, `${field}.pillarIds`, 9)
        .map((value) => choice(value, pillarIds, `${field}.pillarIds`)))],
      contract: nullable(item.contract, (value) => parseContract(value, `${field}.contract`, session, generatedAt)),
      sources: citations,
    };
  });
}

function parseHorizon(value: unknown, horizon: "oneMonth" | "oneYear", session: string, generatedAt: string | null) {
  const raw = record(value, `horizons.${horizon}`);
  return {
    calls: parseSide(raw.calls, `horizons.${horizon}.calls`, session, generatedAt),
    puts: parseSide(raw.puts, `horizons.${horizon}.puts`, session, generatedAt),
  };
}

export function getOptionsScanHorizon(
  report: OptionsScanReport,
  horizon: OptionsScanHorizon,
): { calls: OptionsScanCandidate[]; puts: OptionsScanCandidate[] } | null {
  if (horizon === "twoWeeks") return { calls: report.calls, puts: report.puts };
  return report.horizons?.[horizon] ?? null;
}

export function parseOptionsScanReport(value: unknown, allowArchive = false): OptionsScanReport {
  const raw = record(value, "report");
  if (raw.version !== 1) invalid("version", "must be 1");
  const reportDate = date(raw.reportDate, "reportDate");
  const sessionDate = date(raw.sessionDate, "sessionDate");
  const kind = choice(raw.kind, ["premarket", "next-session"], "kind");
  if (kind === "premarket" ? sessionDate !== reportDate : sessionDate <= reportDate) {
    invalid("sessionDate", "must match a premarket report date or follow a next-session report date");
  }
  const generatedAt = allowArchive && raw.generatedAt === null ? null : timestamp(raw.generatedAt, "generatedAt");
  if (generatedAt && optionsScanDate(new Date(generatedAt)) !== reportDate) {
    invalid("generatedAt", "must fall on reportDate in Toronto time");
  }
  const macro = nullable(raw.macro, parseMacro);
  if (macro && generatedAt && macro.generatedAt > generatedAt) invalid("macro.generatedAt", "must be at or before the report timestamp");
  const citations = sources(raw.sources, "sources");
  if (citations.length === 0) invalid("sources", "must cite the report's sources");
  const calls = parseSide(raw.calls, "calls", sessionDate, generatedAt);
  const puts = parseSide(raw.puts, "puts", sessionDate, generatedAt);
  let horizons: OptionsScanReport["horizons"];
  if (raw.horizons !== undefined) {
    const horizonObject = record(raw.horizons, "horizons");
    if (!("oneMonth" in horizonObject) || !("oneYear" in horizonObject)) {
      invalid("horizons", "must include complete oneMonth and oneYear sides");
    }
    horizons = {
      oneMonth: parseHorizon(horizonObject.oneMonth, "oneMonth", sessionDate, generatedAt),
      oneYear: parseHorizon(horizonObject.oneYear, "oneYear", sessionDate, generatedAt),
    };
  }
  return {
    version: 1, reportDate, sessionDate, generatedAt, kind, macro,
    summary: string(raw.summary, "summary", 3_000),
    calls, puts,
    ...(horizons ? { horizons } : {}),
    sources: citations,
  };
}
