import { describe, expect, it } from "vitest";
import { alignFlowBreadth } from "./flow-breadth";

const flows = {
  status: "available" as const,
  generatedAt: "2026-11-20T00:00:00Z",
  weeks: [
    { weekEnding: "2026-11-11", domestic: 100, world: null, bonds: null, etfDomestic: null, mutualDomestic: null },
    { weekEnding: "2026-11-18", domestic: -50, world: null, bonds: null, etfDomestic: null, mutualDomestic: null },
  ],
};

describe("flow breadth alignment", () => {
  it("uses common sessions and the prior matching week, including holidays", () => {
    const rsp = [{ date: "2026-11-10", close: 100 }, { date: "2026-11-11", close: 102 }, { date: "2026-11-17", close: 103 }];
    const spy = [{ date: "2026-11-10", close: 200 }, { date: "2026-11-11", close: 201 }, { date: "2026-11-17", close: 202 }];
    expect(alignFlowBreadth(flows, rsp, spy)).toMatchObject([
      { weekEnding: "2026-11-11", priceStartDate: null, priceEndDate: "2026-11-11", rspSpyReturnPct: null },
      { weekEnding: "2026-11-18", priceStartDate: "2026-11-11", priceEndDate: "2026-11-17", rspSpyReturnPct: expect.closeTo(0.4805, 3) },
    ]);
  });

  it("does not fabricate a return when no prior common session exists", () => {
    const rows = [{ date: "2026-11-18", close: 100 }];
    expect(alignFlowBreadth({ ...flows, weeks: [flows.weeks[0]] }, rows, rows)).toEqual([{ weekEnding: "2026-11-11", domesticFlow: 100, priceStartDate: null, priceEndDate: null, rspSpyReturnPct: null }]);
  });

  it("rejects an old end close and never reuses the same session", () => {
    const oneSession = [{ date: "2026-11-11", close: 100 }];
    expect(alignFlowBreadth({ ...flows, weeks: [flows.weeks[1]] }, oneSession, oneSession)[0]).toMatchObject({
      priceStartDate: "2026-11-11",
      priceEndDate: null,
      rspSpyReturnPct: null,
    });
    const staleEnd = [{ date: "2026-11-11", close: 100 }, { date: "2026-11-12", close: 101 }];
    expect(alignFlowBreadth({ ...flows, weeks: [flows.weeks[1]] }, staleEnd, staleEnd)[0]).toMatchObject({
      priceStartDate: "2026-11-11",
      priceEndDate: null,
      rspSpyReturnPct: null,
    });
  });
});
