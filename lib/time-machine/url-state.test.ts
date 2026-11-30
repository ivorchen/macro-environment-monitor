import { describe, expect, it } from "vitest";

import { decodeTimeMachineState, encodeTimeMachineState } from "./url-state";

describe("time-machine url state", () => {
  it("round-trips valid view, week, baseline, preset, and slider overrides", () => {
    const encoded = encodeTimeMachineState({
      view: "what-if",
      week: "2008-10-17",
      baseline: "live",
      preset: "credit-crunch",
      overrides: {
        "credit-hy-spreads": 7.8,
        "nfci-level": 0.65,
        "rates-10y-minus-2y": -0.5,
      },
    });

    const decoded = decodeTimeMachineState(encoded);
    expect(decoded).toEqual({
      view: "what-if",
      week: "2008-10-17",
      baseline: "live",
      preset: "credit-crunch",
      overrides: {
        "credit-hy-spreads": 7.8,
        "nfci-level": 0.65,
        "rates-10y-minus-2y": -0.5,
      },
    });
  });

  it("ignores unknown keys, malformed dates, NaN, and clamps out-of-range overrides", () => {
    const decoded = decodeTimeMachineState(
      "view=bogus&week=not-a-date&preset=nope&ov=unknown:10,positioning-vix:999,credit-hy-spreads:NaN,nfci-level:-99",
    );
    expect(decoded.view).toBe("replay");
    expect(decoded.week).toBeUndefined();
    expect(decoded.preset).toBeUndefined();
    expect(decoded.overrides).toEqual({
      "positioning-vix": 75,
      "nfci-level": -1.0,
    });
  });
});
