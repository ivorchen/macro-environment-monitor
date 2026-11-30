import type { RiskZone } from "@/lib/risk-score";
import type { MessageKey } from "@/lib/i18n";
import { TIME_MACHINE_PILLAR_IDS, type TimeMachinePillarId } from "@/lib/time-machine/types";

export function zoneColorVar(zone: RiskZone | "unavailable"): string {
  switch (zone) {
    case "euphoric":
      return "var(--tm-euphoric)";
    case "supportive":
      return "var(--tm-positive)";
    case "mixed":
      return "var(--tm-accent)";
    case "cautious":
      return "var(--tm-warning)";
    case "defensive":
      return "var(--tm-danger)";
    case "unavailable":
    default:
      return "var(--tm-ink-muted)";
  }
}

export function zoneAccentHex(zone: RiskZone | "unavailable"): string {
  switch (zone) {
    case "euphoric":
      return "#a3e635";
    case "supportive":
      return "#10b981";
    case "mixed":
      return "#2563eb";
    case "cautious":
      return "#d97706";
    case "defensive":
      return "#dc2626";
    case "unavailable":
    default:
      return "#71717a";
  }
}

export function zoneMessageKey(zone: RiskZone | "unavailable"): MessageKey {
  const safe: RiskZone = zone === "unavailable" ? "mixed" : zone;
  return `risk.zone.${safe}` as MessageKey;
}

export function formatSignedNumber(
  value: number | null | undefined,
  digits = 1,
  suffix = "",
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const prefix = value > 0 ? "+" : "";
  return `${prefix}${value.toFixed(digits)}${suffix}`;
}

export function formatIsoDateLocalized(
  dateStr: string | null | undefined,
  intlLocale: string,
): string {
  if (!dateStr) return "—";
  const parsed = Date.parse(`${dateStr}T00:00:00Z`);
  if (!Number.isFinite(parsed)) return dateStr;
  return new Intl.DateTimeFormat(intlLocale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(parsed));
}

export function buildRadarGeometry(
  values: ReadonlyArray<number | null>,
  cx: number,
  cy: number,
  radius: number,
): {
  axes: Array<{
    pillarId: TimeMachinePillarId;
    angle: number;
    x2: number;
    y2: number;
    lx: number;
    ly: number;
  }>;
  rings: string[];
  polygonPoints: string;
  dots: Array<{ x: number; y: number; value: number; pillarId: TimeMachinePillarId }>;
} {
  const count = TIME_MACHINE_PILLAR_IDS.length;
  const axes = TIME_MACHINE_PILLAR_IDS.map((pillarId, index) => {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / count;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return {
      pillarId,
      angle,
      x2: cx + cos * radius,
      y2: cy + sin * radius,
      lx: cx + cos * (radius + 24),
      ly: cy + sin * (radius + 24),
    };
  });

  const rings = [25, 50, 75, 100].map((level) =>
    axes
      .map((axis) => {
        const r = (level / 100) * radius;
        return `${(cx + Math.cos(axis.angle) * r).toFixed(1)},${(cy + Math.sin(axis.angle) * r).toFixed(1)}`;
      })
      .join(" "),
  );

  const dots: Array<{ x: number; y: number; value: number; pillarId: TimeMachinePillarId }> = [];
  const polyCoords = axes.map((axis, idx) => {
    const raw = values[idx];
    const safeVal = raw === null || raw === undefined ? 0 : Math.min(100, Math.max(0, raw));
    const r = (safeVal / 100) * radius;
    const x = cx + Math.cos(axis.angle) * r;
    const y = cy + Math.sin(axis.angle) * r;
    if (raw !== null && raw !== undefined) {
      dots.push({ x, y, value: raw, pillarId: axis.pillarId });
    }
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  return {
    axes,
    rings,
    polygonPoints: polyCoords.join(" "),
    dots,
  };
}
