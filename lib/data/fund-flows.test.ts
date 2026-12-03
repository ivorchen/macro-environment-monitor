import { describe, expect, it } from "vitest";
import type { IndicatorDataCache } from "./cache";
import { loadFundFlows, parseIciFlowTable, trailingFourWeekSums } from "./fund-flows";

function table(dates: string[], domestic: string[], world = domestic, bond = domestic) {
  return "<table>" + [
    ["", ...dates], ["Domestic", ...domestic], ["World", ...world], ["Bond", ...bond],
  ].map(cells => "<tr>" + cells.map(cell => `<td>${cell}</td>`).join("") + "</tr>").join("") + "</table>";
}

describe("ICI weekly releases", () => {
  it("sums four consecutive weeks including holiday-shifted endings and rejects skipped weeks", () => {
    const weeks = ["2026-10-28", "2026-11-04", "2026-11-11", "2026-11-18"].map((weekEnding, index) => ({ weekEnding, domestic: index + 1, world: null, bonds: null, etfDomestic: index + 10, mutualDomestic: index + 20 }));
    expect(trailingFourWeekSums(weeks)).toEqual({ domestic: 10, etfDomestic: 46, mutualDomestic: 86 });
    const holidayShifted = ["2026-11-04", "2026-11-11", "2026-11-18", "2026-11-24"].map((weekEnding, index) => ({ weekEnding, domestic: index + 1, world: null, bonds: null, etfDomestic: index + 10, mutualDomestic: index + 20 }));
    expect(trailingFourWeekSums(holidayShifted)).toEqual({ domestic: 10, etfDomestic: 46, mutualDomestic: 86 });
    const skippedWeek = ["2026-10-28", "2026-11-04", "2026-11-18", "2026-11-25"].map((weekEnding, index) => ({ weekEnding, domestic: index + 1, world: null, bonds: null, etfDomestic: index + 10, mutualDomestic: index + 20 }));
    expect(trailingFourWeekSums(skippedWeek)).toBeNull();
    expect(trailingFourWeekSums(weeks.map((week, index) => index === 2 ? { ...week, etfDomestic: null } : week))).toEqual({ domestic: 10, etfDomestic: null, mutualDomestic: 86 });
  });

  it("reads date columns, signs, explicit zero, short rows and malformed dates", () => {
    const html = table(["11/18/2026", "2/30/2026", "11/11/2026"], ["38,230", "1", "(250)"], ["0"], ["—"]);
    expect(parseIciFlowTable(html)).toEqual([
      { weekEnding: "2026-11-11", domestic: -250, world: null, bonds: null },
      { weekEnding: "2026-11-18", domestic: 38230, world: 0, bonds: null },
    ]);
  });

  it("date-matches split series and retains combined flows if one source fails", async () => {
    const fetcher: typeof fetch = async url => String(url).endsWith("/flows")
      ? new Response("", { status: 503 })
      : new Response(String(url).endsWith("/etf_flows") ? table(["11/11/2026"], ["37060"]) : table(["11/18/2026", "11/11/2026"], ["38230", "31506"]));
    const response = await loadFundFlows({ fetcher, now: new Date("2026-12-15") });
    expect(response.status).toBe("stale");
    expect(response.weeks[0].etfDomestic).toBe(37060);
    expect(response.weeks[1]).toMatchObject({ domestic: 38230, etfDomestic: null, mutualDomestic: null });
  });

  it("retains a 13-week history and applies revisions from overlapping releases", async () => {
    const store = new Map<string, unknown>();
    const cache: IndicatorDataCache = {
      backend: "redis",
      get: async <T>(key: string) => (store.get(key) as T | undefined) ?? null,
      set: async (key, value) => { store.set(key, value); },
    };
    const start = Date.parse("2026-08-05");
    for (let week = 0; week < 15; week++) {
      const now = new Date(start + week * 7 * 86_400_000);
      const previous = new Date(now.getTime() - 7 * 86_400_000);
      const dates = [now, previous].map(d => d.toLocaleDateString("en-US", { timeZone: "UTC" }));
      store.delete("fund-flows:ici:v1");
      const result = await loadFundFlows({ cache, now, fetcher: async () => new Response(table(dates, ["2", "3"])) });
      expect(result.status).toBe("available");
      expect(result.weeks).toHaveLength(Math.min(week + 2, 13));
      expect(result.weeks.at(-2)?.domestic).toBe(3);
    }
  });

  it("preserves archived split values when a later release is partial", async () => {
    const store = new Map<string, unknown>();
    const cache: IndicatorDataCache = {
      backend: "redis",
      get: async <T>(key: string) => (store.get(key) as T | undefined) ?? null,
      set: async (key, value) => { store.set(key, value); },
    };
    const all: typeof fetch = async (url) => {
      const value = String(url);
      if (value.endsWith("/combined_flows")) return new Response(table(["11/18/2026"], ["100"]));
      if (value.endsWith("/etf_flows")) return new Response(table(["11/18/2026"], ["40"]));
      return new Response(table(["11/18/2026"], ["60"]));
    };
    store.delete("fund-flows:ici:v1");
    await loadFundFlows({ cache, fetcher: all, now: new Date("2026-11-19") });
    store.delete("fund-flows:ici:v1");
    const partial = await loadFundFlows({
      cache,
      now: new Date("2026-11-20"),
      fetcher: async (url) => String(url).endsWith("/etf_flows")
        ? new Response(table(["11/18/2026"], ["45"]))
        : String(url).endsWith("/combined_flows")
          ? new Response(table(["11/18/2026"], ["110"]))
          : new Response("failed", { status: 503 }),
    });
    expect(partial.weeks).toContainEqual(expect.objectContaining({ domestic: 110, etfDomestic: 45, mutualDomestic: 60 }));
  });

  it("skips legacy v1 cache reads when all five weekly fields are observed", async () => {
    const store = new Map<string, unknown>();
    const readKeys: string[] = [];
    const cache: IndicatorDataCache = {
      backend: "redis",
      get: async <T>(key: string) => {
        readKeys.push(key);
        return (store.get(key) as T | undefined) ?? null;
      },
      set: async (key, value) => { store.set(key, value); },
    };
    const all: typeof fetch = async (url) => {
      const value = String(url);
      if (value.endsWith("/combined_flows")) return new Response(table(["11/18/2026"], ["100"]));
      if (value.endsWith("/etf_flows")) return new Response(table(["11/18/2026"], ["40"]));
      return new Response(table(["11/18/2026"], ["60"]));
    };
    await loadFundFlows({ cache, fetcher: all, now: new Date("2026-11-19") });
    expect(readKeys).not.toContain("fund-flows:ici:week:2026-11-18:v1");
  });

  it("loads KV history in one batch and skips identical writes", async () => {
    const store = new Map<string, unknown>([
      ["fund-flows:ici:week:2026-11-11:v2:domestic", 90],
      ["fund-flows:ici:week:2026-11-18:v2:domestic", 100],
      ["fund-flows:ici:week:2026-11-18:v1", { mutualDomestic: 40 }],
    ]);
    const batches: string[][] = [];
    const cache: IndicatorDataCache = {
      backend: "kv",
      get: async () => null,
      getMany: async <T>(keys: readonly string[]) => {
        batches.push([...keys]);
        return new Map(keys.map(key => [key, (store.get(key) as T | undefined) ?? null]));
      },
      set: async (key, value) => {
        expect(key).not.toBe("fund-flows:ici:week:2026-11-18:v2:domestic");
        store.set(key, value);
      },
    };
    const result = await loadFundFlows({
      cache,
      now: new Date("2026-11-19"),
      fetcher: async url => String(url).endsWith("/flows")
        ? new Response("Unavailable", { status: 503 })
        : new Response(table(["11/18/2026"], ["100"])),
    });
    expect(batches).toHaveLength(1);
    expect(result.weeks).toMatchObject([{ domestic: 90 }, { domestic: 100, mutualDomestic: 40 }]);
  });

  it("returns unavailable when the combined release cannot be read", async () => {
    const result = await loadFundFlows({ fetcher: async () => new Response("Unavailable", { status: 403 }) });
    expect(result).toMatchObject({ status: "unavailable", weeks: [] });
  });

  it("serves the cached release as stale during a provider outage", async () => {
    const state = new Map<string, unknown>();
    const cache: IndicatorDataCache = {
      backend: "kv",
      get: async <T>(key: string) => (state.get(key) as T | undefined) ?? null,
      set: async (key, value) => { state.set(key, value); },
    };
    const available = await loadFundFlows({
      cache,
      now: new Date("2026-11-19"),
      fetcher: async () => new Response(table(["11/18/2026"], ["100"])),
    });
    state.delete("fund-flows:ici:v1");
    const stale = await loadFundFlows({
      cache,
      now: new Date("2026-11-20"),
      fetcher: async () => new Response("Forbidden", { status: 403 }),
    });
    expect(stale).toEqual({ ...available, status: "stale" });
  });
});
