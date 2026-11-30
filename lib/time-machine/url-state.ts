import {
  SHOCK_PRESETS,
  WHAT_IF_CONTROLS,
  type ShockPresetId,
  type WhatIfControlKey,
  type WhatIfOverrides,
} from "./what-if";

export type TimeMachineViewTab = "replay" | "what-if" | "analogs" | "card";
export type BaselineSourceMode = "week" | "live";

export interface TimeMachineUrlState {
  view: TimeMachineViewTab;
  week?: string;
  baseline: BaselineSourceMode;
  preset?: ShockPresetId;
  overrides: WhatIfOverrides;
}

const VALID_VIEWS = new Set<TimeMachineViewTab>(["replay", "what-if", "analogs", "card"]);
const VALID_PRESETS = new Set<ShockPresetId>(SHOCK_PRESETS.map((p) => p.id));
const CONTROL_BY_KEY = new Map(WHAT_IF_CONTROLS.map((ctrl) => [ctrl.key, ctrl]));

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function encodeTimeMachineState(state: TimeMachineUrlState): string {
  const params = new URLSearchParams();
  if (state.view !== "replay") {
    params.set("view", state.view);
  }
  if (state.week && /^\d{4}-\d{2}-\d{2}$/.test(state.week)) {
    params.set("week", state.week);
  }
  if (state.baseline === "live") {
    params.set("base", "live");
  }
  if (state.preset && VALID_PRESETS.has(state.preset)) {
    params.set("preset", state.preset);
  }

  const overridePairs: string[] = [];
  for (const ctrl of WHAT_IF_CONTROLS) {
    const val = state.overrides[ctrl.key];
    if (typeof val === "number" && Number.isFinite(val)) {
      const clamped = clamp(val, ctrl.min, ctrl.max);
      overridePairs.push(`${ctrl.key}:${Number(clamped.toFixed(3))}`);
    }
  }
  if (overridePairs.length > 0) {
    params.set("ov", overridePairs.join(","));
  }
  return params.toString();
}

export function decodeTimeMachineState(
  input: string | URLSearchParams | Readonly<Record<string, string | string[] | undefined>>,
): TimeMachineUrlState {
  let params: URLSearchParams;
  if (typeof input === "string") {
    params = new URLSearchParams(input.startsWith("?") ? input.slice(1) : input);
  } else if (input instanceof URLSearchParams) {
    params = input;
  } else {
    params = new URLSearchParams();
    for (const [k, v] of Object.entries(input)) {
      if (typeof v === "string") params.set(k, v);
      else if (Array.isArray(v) && typeof v[0] === "string") params.set(k, v[0]);
    }
  }

  const rawView = params.get("view") as TimeMachineViewTab | null;
  const view: TimeMachineViewTab = rawView && VALID_VIEWS.has(rawView) ? rawView : "replay";

  const rawWeek = params.get("week");
  const week = rawWeek && /^\d{4}-\d{2}-\d{2}$/.test(rawWeek) ? rawWeek : undefined;

  const baseline: BaselineSourceMode = params.get("base") === "live" ? "live" : "week";

  const rawPreset = params.get("preset") as ShockPresetId | null;
  const preset = rawPreset && VALID_PRESETS.has(rawPreset) ? rawPreset : undefined;

  const overrides: WhatIfOverrides = {};
  const rawOv = params.get("ov");
  if (rawOv) {
    for (const entry of rawOv.split(",")) {
      const sep = entry.indexOf(":");
      if (sep <= 0) continue;
      const key = entry.slice(0, sep) as WhatIfControlKey;
      const spec = CONTROL_BY_KEY.get(key);
      if (!spec) continue;
      const num = Number(entry.slice(sep + 1));
      if (!Number.isFinite(num)) continue;
      overrides[key] = clamp(num, spec.min, spec.max);
    }
  }

  return {
    view,
    week,
    baseline,
    preset,
    overrides,
  };
}
