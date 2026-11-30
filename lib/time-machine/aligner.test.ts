import { describe, expect, it } from "vitest";

import { buildTimeMachineDataset } from "./aligner";
import { scoreFromSnapshotInputs } from "./scorer-adapter";

describe("time-machine aligner", () => {
  it("respects publication lags and preserves missing pre-inception inputs as null", () => {
    const dataset = buildTimeMachineDataset(
      {
        fred: {
          // Monthly CPI: 1999-01 to 2000-02
          CPILFESL: [
            { date: "1999-01-01", value: 100 },
            { date: "1999-02-01", value: 100 },
            { date: "2000-01-01", value: 102.5 },
            { date: "2000-02-01", value: 103.0 },
          ],
          // Daily 2Y/10Y from 2000-01-03
          DGS2: [{ date: "2000-01-06", value: 6.3 }],
          DGS10: [{ date: "2000-01-06", value: 6.5 }],
          // DFII10 intentionally omitted (didn't exist in 2000)
          VIXCLS: [{ date: "2000-01-07", value: 22.0 }],
        },
        market: {
          "^GSPC": [
            { date: "1999-12-30", value: 1460 },
            { date: "2000-01-07", value: 1441 },
          ],
        },
      },
      { startDate: "2000-01-07", endDate: "2000-02-25" },
    );

    const jan7 = dataset.snapshots.find((s) => s.weekEndDate === "2000-01-07")!;
    expect(jan7).toBeDefined();
    // 2000-01-01 CPI has 45d lag -> NOT available on 2000-01-07!
    expect(jan7.inputs["inflation-core-cpi"].value).toBeNull();
    expect(jan7.inputs["rates-real-10y"].value).toBeNull();
    expect(jan7.inputs["credit-regional-banks"].value).toBeNull();
    expect(jan7.score.missingKeys).toContain("inflation-core-cpi");
    expect(jan7.score.missingKeys).toContain("rates-real-10y");
    // Available series are scored properly
    expect(jan7.inputs["rates-2y"].value).toBe(6.3);
    expect(jan7.inputs["rates-10y"].value).toBe(6.5);
    expect(jan7.inputs["positioning-vix"].value).toBe(22.0);
    expect(jan7.score.availableInputs).toBe(2);

    // By 2000-02-18 (48 days after 2000-01-01), Jan 2000 CPI becomes available
    const feb18 = dataset.snapshots.find((s) => s.weekEndDate === "2000-02-18")!;
    expect(feb18.inputs["inflation-core-cpi"].value).toBeCloseTo(2.5, 4);
    expect(feb18.inputs["inflation-core-cpi"].observationDate).toBe("2000-01-01");
    expect(feb18.inputs["inflation-core-cpi"].effectiveAvailableDate).toBe("2000-02-15");
    expect(feb18.inputs["inflation-core-cpi"].lagAdjusted).toBe(true);
  });

  it("computes 20-session relative return and exact score parity", () => {
    const tradingDays: string[] = [];
    const baseMs = Date.parse("2005-01-03T00:00:00Z");
    for (let i = 0; i < 30; i += 1) {
      const d = new Date(baseMs + i * 86_400_000);
      if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) {
        tradingDays.push(d.toISOString().slice(0, 10));
      }
    }

    const spy = tradingDays.map((date) => ({ date, value: 100 }));
    const rsp = tradingDays.map((date, idx) => ({
      date,
      value: idx === tradingDays.length - 1 ? 105 : 100,
    }));

    const dataset = buildTimeMachineDataset(
      {
        fred: {
          VIXCLS: [{ date: tradingDays.at(-1)!, value: 16 }],
        },
        market: {
          "^GSPC": tradingDays.map((date, idx) => ({ date, value: 1200 - idx })),
          SPY: spy,
          RSP: rsp,
        },
      },
      { startDate: "2005-02-04", endDate: "2005-02-04" },
    );

    const snap = dataset.snapshots[0];
    expect(snap.inputs["breadth-equal-weight"].value).toBeCloseTo(5, 4);
    const recomputed = scoreFromSnapshotInputs(snap.inputs, dataset.generatedAt);
    expect(recomputed.composite).toBe(snap.score.composite);
    expect(recomputed.zone).toBe(snap.score.zone);
  });
});
