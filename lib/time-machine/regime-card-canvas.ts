import { translate, type Locale, type MessageKey } from "@/lib/i18n";
import type { AnalogMatch } from "@/lib/time-machine/analog-matcher";
import { TIME_MACHINE_PILLAR_IDS, type WeeklyMacroSnapshot } from "@/lib/time-machine/types";
import type { WhatIfEvaluation } from "@/lib/time-machine/what-if";

export type RegimeCardMode = "replay" | "what-if" | "analogs";
export type RegimeCardAspect = "portrait" | "landscape";
export type RegimeCardTheme = "dark" | "light";

export interface RenderRegimeCardOptions {
  canvas: HTMLCanvasElement;
  mode: RegimeCardMode;
  aspect: RegimeCardAspect;
  theme: RegimeCardTheme;
  locale: Locale;
  snapshot: WeeklyMacroSnapshot;
  evaluation: WhatIfEvaluation;
  analogs: readonly AnalogMatch[];
  whatIfBaselineSource?: "live" | "replay";
  whatIfBaselineDate?: string;
}

const FONT_STACK = '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif';
const DISPLAY_STACK = '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif';
const MONO_STACK = '"JetBrains Mono", "SF Mono", Menlo, Consolas, monospace';

function zoneLabel(locale: Locale, zone: string): string {
  const safe = zone === "unavailable" ? "mixed" : zone;
  return translate(locale, `risk.zone.${safe}` as MessageKey);
}

function zoneColor(zone: string, isDark: boolean): string {
  switch (zone) {
    case "euphoric":
      return isDark ? "#a3e635" : "#4d7c0f";
    case "supportive":
      return isDark ? "#34d399" : "#059669";
    case "mixed":
      return isDark ? "#60a5fa" : "#2563eb";
    case "cautious":
      return isDark ? "#fbbf24" : "#d97706";
    case "defensive":
    default:
      return isDark ? "#f87171" : "#dc2626";
  }
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function formatSigned(val: number | null | undefined, digits = 1, suffix = ""): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  return `${val > 0 ? "+" : ""}${val.toFixed(digits)}${suffix}`;
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const lines: string[] = [];
  let current = "";
  const tokens = text.includes(" ") ? text.split(/(\s+)/) : Array.from(text);

  for (const token of tokens) {
    const candidate = current + token;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current.trim().length > 0) {
        lines.push(current.trimEnd());
        current = token.trimStart();
      } else {
        for (const ch of Array.from(token)) {
          if (ctx.measureText(current + ch).width <= maxWidth) {
            current += ch;
          } else {
            lines.push(current);
            current = ch;
          }
        }
      }
    }
  }
  if (current.trim().length > 0) {
    lines.push(current.trim());
  }
  return lines;
}

export function renderRegimeCardToCanvas(options: RenderRegimeCardOptions): void {
  const { canvas, mode, aspect, theme, locale, snapshot, evaluation, analogs } = options;
  const width = aspect === "portrait" ? 1080 : 1920;
  const height = aspect === "portrait" ? 1350 : 1080;
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const isDark = theme === "dark";
  const bg = isDark ? "#08090a" : "#ffffff";
  const cardBg = isDark ? "#0f1011" : "#f4f5f8";
  const innerBg = isDark ? "#151618" : "#ffffff";
  const border = isDark ? "#23252a" : "rgba(17,17,17,0.10)";
  const ink = isDark ? "#f7f8f8" : "#111111";
  const muted = isDark ? "#686e78" : "#71717a";
  const accent = isDark ? "#60a5fa" : "#2563eb";
  const positive = isDark ? "#34d399" : "#059669";
  const danger = isDark ? "#f87171" : "#dc2626";

  // Canvas Background
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle architectural dot grid
  ctx.fillStyle = isDark ? "rgba(255,255,255,0.065)" : "rgba(17,17,17,0.065)";
  for (let gx = 24; gx < width; gx += 28) {
    for (let gy = 24; gy < height; gy += 28) {
      ctx.fillRect(gx, gy, 1.5, 1.5);
    }
  }

  const pad = aspect === "portrait" ? 64 : 76;
  const innerW = width - pad * 2;

  // Header Eyebrow + Geometric Display Title
  ctx.fillStyle = accent;
  ctx.font = `600 20px ${MONO_STACK}`;
  ctx.fillText(translate(locale, "tm.eyebrow").toUpperCase(), pad, pad + 24);

  const modeTitle =
    mode === "replay"
      ? translate(locale, "tm.card.modeReplay")
      : mode === "what-if"
        ? translate(locale, "tm.card.modeWhatIf")
        : translate(locale, "tm.card.modeAnalogs");

  ctx.fillStyle = ink;
  ctx.font = `600 48px ${DISPLAY_STACK}`;
  ctx.fillText(modeTitle, pad, pad + 82);

  ctx.fillStyle = muted;
  ctx.font = `500 22px ${MONO_STACK}`;
  const baselineLabel =
    mode === "what-if" && options.whatIfBaselineSource && options.whatIfBaselineDate
      ? `${translate(locale, options.whatIfBaselineSource === "live" ? "tm.card.baselineLive" : "tm.card.baselineReplay")} · ${options.whatIfBaselineDate}`
      : snapshot.weekEndDate;
  ctx.fillText(`${baselineLabel} · macro-risk-v2-alpha`, pad, pad + 126);

  const contentTop = pad + 160;
  const footerHeight = aspect === "portrait" ? 132 : 108;
  const contentHeight = height - contentTop - pad - footerHeight;

  // Main Panel
  roundRect(ctx, pad, contentTop, innerW, contentHeight, 24);
  ctx.fillStyle = cardBg;
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.stroke();

  if (mode === "replay") {
    const score = snapshot.score.composite;
    const zColor = zoneColor(snapshot.score.zone, isDark);

    ctx.fillStyle = zColor;
    ctx.font = `600 124px ${MONO_STACK}`;
    ctx.fillText(score !== null ? String(score) : "—", pad + 44, contentTop + 142);

    ctx.fillStyle = ink;
    ctx.font = `600 32px ${FONT_STACK}`;
    ctx.fillText(zoneLabel(locale, snapshot.score.zone), pad + 240, contentTop + 96);

    ctx.fillStyle = muted;
    ctx.font = `500 21px ${MONO_STACK}`;
    ctx.fillText(
      `SPX ${snapshot.marketContext.spxClose?.toFixed(0) ?? "—"} (${formatSigned(snapshot.marketContext.spxDrawdownPct, 1, "%")}) · ${snapshot.score.availableInputs}/${snapshot.score.expectedInputs}`,
      pad + 240,
      contentTop + 138,
    );

    const barStartY = contentTop + 196;
    const rowGap = aspect === "portrait" ? 74 : 50;
    const cols = aspect === "portrait" ? 1 : 2;
    const colW = cols === 1 ? innerW - 88 : (innerW - 132) / 2;

    TIME_MACHINE_PILLAR_IDS.forEach((pillarId, idx) => {
      const col = cols === 1 ? 0 : idx % 2;
      const row = cols === 1 ? idx : Math.floor(idx / 2);
      const x = pad + 44 + col * (colW + 44);
      const y = barStartY + row * rowGap;
      const pScore = snapshot.score.pillars[pillarId].score;

      ctx.fillStyle = ink;
      ctx.font = `500 21px ${FONT_STACK}`;
      ctx.fillText(translate(locale, `pillar.${pillarId}` as MessageKey), x, y + 22);

      ctx.fillStyle = muted;
      ctx.font = `600 21px ${MONO_STACK}`;
      const scoreText = pScore !== null ? String(pScore) : "—";
      ctx.fillText(scoreText, x + colW - 44, y + 22);

      roundRect(ctx, x, y + 34, colW, 10, 5);
      ctx.fillStyle = innerBg;
      ctx.fill();

      if (pScore !== null && pScore > 0) {
        roundRect(ctx, x, y + 34, Math.max(10, (pScore / 100) * colW), 10, 5);
        ctx.fillStyle = pScore >= 60 ? positive : pScore <= 40 ? danger : accent;
        ctx.fill();
      }
    });
  } else if (mode === "what-if") {
    const baseScore = evaluation.baseline.composite;
    const stressScore = evaluation.stressed.composite;
    const zColor = zoneColor(evaluation.stressed.zone, isDark);

    ctx.fillStyle = muted;
    ctx.font = `500 21px ${FONT_STACK}`;
    ctx.fillText(
      `${translate(locale, "tm.whatIf.baselineLabel")} → ${translate(locale, "tm.whatIf.stressedLabel")}`,
      pad + 44,
      contentTop + 56,
    );

    ctx.fillStyle = ink;
    ctx.font = `600 84px ${MONO_STACK}`;
    ctx.fillText(`${baseScore ?? "—"} → `, pad + 44, contentTop + 144);
    const arrowW = ctx.measureText(`${baseScore ?? "—"} → `).width;

    ctx.fillStyle = zColor;
    ctx.fillText(`${stressScore ?? "—"}`, pad + 44 + arrowW, contentTop + 144);

    ctx.fillStyle = evaluation.compositeDelta >= 0 ? positive : danger;
    ctx.font = `600 40px ${MONO_STACK}`;
    ctx.fillText(
      `(${formatSigned(evaluation.exactCompositeDelta, 1)} pts)`,
      pad + 44,
      contentTop + 196,
    );

    const startY = contentTop + 245;
    const rowH = aspect === "portrait" ? 68 : 40;
    evaluation.pillarDeltas.forEach((delta, idx) => {
      const y = startY + idx * rowH;
      const barCenter = pad + innerW * 0.56;
      const maxBarW = innerW * 0.28;
      const barW = Math.min(maxBarW, (Math.abs(delta.contributionDelta) / 10) * maxBarW);

      ctx.fillStyle = ink;
      ctx.font = `500 21px ${FONT_STACK}`;
      ctx.fillText(
        translate(locale, `pillar.${delta.pillarId}` as MessageKey),
        pad + 44,
        y + 24,
      );

      roundRect(ctx, barCenter - maxBarW, y + 10, maxBarW * 2, 14, 4);
      ctx.fillStyle = innerBg;
      ctx.fill();

      if (Math.abs(delta.contributionDelta) >= 0.05) {
        const isPos = delta.contributionDelta > 0;
        ctx.fillStyle = isPos ? positive : danger;
        roundRect(
          ctx,
          isPos ? barCenter : barCenter - barW,
          y + 10,
          Math.max(6, barW),
          14,
          4,
        );
        ctx.fill();
      }

      ctx.fillStyle =
        delta.contributionDelta > 0.05
          ? positive
          : delta.contributionDelta < -0.05
            ? danger
            : muted;
      ctx.font = `600 21px ${MONO_STACK}`;
      ctx.fillText(formatSigned(delta.contributionDelta, 1), pad + innerW - 110, y + 24);
    });
  } else {
    const top3 = analogs.slice(0, 3);
    const cardGap = 24;
    const boxY = contentTop + 36;
    const isPortrait = aspect === "portrait";
    const boxW = isPortrait ? innerW - 72 : (innerW - 72 - cardGap * 2) / 3;
    const boxH = isPortrait ? (contentHeight - 72 - cardGap * 2) / 3 : contentHeight - 72;

    top3.forEach((match, idx) => {
      const bx = isPortrait ? pad + 36 : pad + 36 + idx * (boxW + cardGap);
      const by = isPortrait ? boxY + idx * (boxH + cardGap) : boxY;

      roundRect(ctx, bx, by, boxW, boxH, 16);
      ctx.fillStyle = innerBg;
      ctx.fill();
      ctx.strokeStyle = border;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = accent;
      ctx.font = `600 21px ${MONO_STACK}`;
      ctx.fillText(`#${idx + 1} · ${match.snapshot.weekEndDate}`, bx + 28, by + 44);

      ctx.fillStyle = positive;
      ctx.font = `600 42px ${MONO_STACK}`;
      ctx.fillText(`${match.similarityPct}%`, bx + 28, by + 98);

      ctx.fillStyle = muted;
      ctx.font = `500 20px ${FONT_STACK}`;
      ctx.fillText(
        `${zoneLabel(locale, match.snapshot.score.zone)} (${match.snapshot.score.composite ?? "—"})`,
        bx + 150,
        by + 94,
      );

      const fwdLine = `3M ${formatSigned(match.snapshot.marketContext.fwdReturn3mPct, 1, "%")}  |  6M ${formatSigned(match.snapshot.marketContext.fwdReturn6mPct, 1, "%")}  |  12M ${formatSigned(match.snapshot.marketContext.fwdReturn12mPct, 1, "%")}`;
      ctx.fillStyle = ink;
      ctx.font = `500 20px ${MONO_STACK}`;
      ctx.fillText(fwdLine, bx + 28, by + (isPortrait ? 152 : 165));

      if (match.episode) {
        ctx.fillStyle = muted;
        ctx.font = `500 20px ${FONT_STACK}`;
        const epLines = wrapCanvasText(ctx, match.episode.label[locale], boxW - 56).slice(
          0,
          2,
        );
        epLines.forEach((line, lineIdx) => {
          ctx.fillText(line, bx + 28, by + (isPortrait ? 196 : 220) + lineIdx * 28);
        });
      }
    });
  }

  // Footer guardrails & provenance (wrapped safely inside innerW)
  ctx.fillStyle = muted;
  ctx.font = `500 18px ${FONT_STACK}`;
  const proxyLines = wrapCanvasText(
    ctx,
    translate(locale, "tm.alphaProxyNote"),
    innerW,
  ).slice(0, 2);
  const footStartY = height - pad - (proxyLines.length > 1 ? 72 : 46);
  proxyLines.forEach((line, idx) => {
    ctx.fillText(line, pad, footStartY + idx * 24);
  });
  ctx.font = `500 18px ${MONO_STACK}`;
  ctx.fillText(
    `${translate(locale, "tm.card.footnote")} · FRED / BLS / BEA / Nasdaq`,
    pad,
    footStartY + proxyLines.length * 24 + 8,
  );
}
