import { describe, expect, it } from "vitest";

import { calculateReleaseRevision, loadReleaseRevisions } from "./release-revision";

describe("release revisions loader", () => {
  it("returns unavailable with an actionable message when apiKey is missing", async () => {
    const previousKey = process.env.FRED_API_KEY;
    delete process.env.FRED_API_KEY;
    try {
      const response = await loadReleaseRevisions({
        apiKey: "",
        now: new Date("2026-11-29T02:28:00.000Z"),
      });
      expect(response.status).toBe("unavailable");
      expect(response.series).toHaveLength(2);
      expect(response.series[0]?.errorMessage).toContain("FRED_API_KEY");
    } finally {
      if (previousKey !== undefined) process.env.FRED_API_KEY = previousKey;
    }
  });

  it("uses realtime_end=9999-12-31 across UTC midnight and computes revisions from two vintages", async () => {
    const requestedUrls: URL[] = [];

    const mockFetch: typeof fetch = async (input) => {
      const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url);
      requestedUrls.push(url);
      const seriesId = url.searchParams.get("series_id");

      if (url.pathname.endsWith("/fred/series/vintagedates")) {
        return new Response(
          JSON.stringify({ vintage_dates: ["2026-11-06", "2026-10-02"] }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      const vintageDate = url.searchParams.get("realtime_end");
      if (seriesId === "PAYEMS") {
        const observations = vintageDate === "2026-11-06"
          ? [
              { date: "2026-08-01", value: "159000" },
              { date: "2026-09-01", value: "159180" },
              { date: "2026-10-01", value: "159330" },
            ]
          : [
              { date: "2026-08-01", value: "159000" },
              { date: "2026-09-01", value: "159150" },
            ];
        return new Response(JSON.stringify({ observations }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (seriesId === "CPILFESL") {
        const observations = vintageDate === "2026-11-06"
          ? [
              { date: "2025-09-01", value: "300.0" },
              { date: "2025-10-01", value: "300.0" },
              { date: "2026-09-01", value: "309.6" },
              { date: "2026-10-01", value: "309.9" },
            ]
          : [
              { date: "2025-09-01", value: "300.0" },
              { date: "2026-09-01", value: "309.0" },
            ];
        return new Response(JSON.stringify({ observations }), {
          status: 200,
          headers: { "Content-Type": "application/json" } },
        );
      }

      return new Response(JSON.stringify({ error_message: "Unexpected series" }), { status: 400 });
    };

    const result = await loadReleaseRevisions({
      apiKey: "test-fred-key",
      fetcher: mockFetch,
      now: new Date("2026-11-29T02:28:00.000Z"),
    });

    const vintageRequests = requestedUrls.filter((u) => u.pathname.endsWith("/fred/series/vintagedates"));
    expect(vintageRequests).toHaveLength(2);
    for (const url of vintageRequests) {
      expect(url.searchParams.get("realtime_end")).toBe("9999-12-31");
    }

    expect(result.status).toBe("ready");

    const payrolls = result.series.find((s) => s.id === "payrolls");
    expect(payrolls?.status).toBe("ready");
    expect(payrolls?.latest?.value).toBeCloseTo(150, 6);
    expect(payrolls?.prior?.value).toBeCloseTo(150, 6);
    expect(payrolls?.revisedPriorValue).toBeCloseTo(180, 6);
    expect(payrolls?.revision).toBeCloseTo(30, 6);
    expect(payrolls?.releaseIsRevisionOnly).toBe(false);

    const coreCpi = result.series.find((s) => s.id === "core-cpi");
    expect(coreCpi?.status).toBe("ready");
    expect(coreCpi?.latest?.value).toBeCloseTo(3.3, 6);
    expect(coreCpi?.prior?.value).toBeCloseTo(3.0, 6);
    expect(coreCpi?.revisedPriorValue).toBeCloseTo(3.2, 6);
    expect(coreCpi?.revision).toBeCloseTo(0.2, 6);
    expect(coreCpi?.releaseIsRevisionOnly).toBe(false);
  });

  it("falls back to comparable 1-month percent change when the 12-month base month is missing", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url);
      const seriesId = url.searchParams.get("series_id");

      if (url.pathname.endsWith("/fred/series/vintagedates")) {
        return new Response(
          JSON.stringify({ vintage_dates: ["2026-11-10", "2026-10-14"] }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      const vintageDate = url.searchParams.get("realtime_end");
      if (seriesId === "PAYEMS") {
        const observations = vintageDate === "2026-11-10"
          ? [
              { date: "2026-08-01", value: "159000" },
              { date: "2026-09-01", value: "159060" },
              { date: "2026-10-01", value: "159225" },
            ]
          : [
              { date: "2026-08-01", value: "159000" },
              { date: "2026-09-01", value: "159029" },
            ];
        return new Response(JSON.stringify({ observations }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (seriesId === "CPILFESL") {
        const observations = vintageDate === "2026-11-10"
          ? [
              { date: "2025-09-01", value: "330.418" },
              { date: "2025-10-01", value: "." },
              { date: "2026-08-01", value: "337.765" },
              { date: "2026-09-01", value: "338.896" },
              { date: "2026-10-01", value: "339.900" },
            ]
          : [
              { date: "2025-09-01", value: "330.418" },
              { date: "2026-08-01", value: "337.765" },
              { date: "2026-09-01", value: "338.796" },
            ];
        return new Response(JSON.stringify({ observations }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      return new Response(JSON.stringify({ error_message: "Unexpected series" }), { status: 400 });
    };

    const result = await loadReleaseRevisions({
      apiKey: "test-fred-key",
      fetcher: mockFetch,
      now: new Date("2026-11-29T02:30:00.000Z"),
    });

    expect(result.status).toBe("ready");

    const coreCpi = result.series.find((s) => s.id === "core-cpi");
    expect(coreCpi?.status).toBe("ready");
    expect(coreCpi?.latest?.unit).toBe("1-month percent change");
    expect(coreCpi?.prior?.unit).toBe("1-month percent change");
    expect(coreCpi?.latest?.value).toBeCloseTo((339.9 / 338.896 - 1) * 100, 6);
    expect(coreCpi?.revisedPriorValue).toBeCloseTo((338.896 / 337.765 - 1) * 100, 6);
    expect(coreCpi?.prior?.value).toBeCloseTo((338.796 / 337.765 - 1) * 100, 6);
    expect(coreCpi?.revision).toBeCloseTo(
      ((338.896 / 337.765 - 1) - (338.796 / 337.765 - 1)) * 100,
      6,
    );
  });

  it("compares the latest month when both vintages end in October", () => {
    const september = { date: "2026-09-01", value: "159000" };
    const result = calculateReleaseRevision({
      config: { id: "payrolls", metric: "period-change", unit: "thousands of persons" },
      priorReleaseDate: "2026-11-06", latestReleaseDate: "2026-11-12",
      priorObservations: [september, { date: "2026-10-01", value: "159030" }],
      latestObservations: [september, { date: "2026-10-01", value: "159040" }],
    });
    expect(result).toMatchObject({ revisionObservationDate: "2026-10-01", revision: 10 });
  });
});
