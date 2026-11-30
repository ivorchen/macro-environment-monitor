"use client";

import { useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";

import { useI18n } from "@/lib/i18n";
import type { AnalogMatch } from "@/lib/time-machine/analog-matcher";
import {
  renderRegimeCardToCanvas,
  type RegimeCardAspect,
  type RegimeCardMode,
  type RegimeCardTheme,
} from "@/lib/time-machine/regime-card-canvas";
import type { WeeklyMacroSnapshot } from "@/lib/time-machine/types";
import type { WhatIfEvaluation } from "@/lib/time-machine/what-if";
import { cn } from "@/lib/utils";

interface RegimeCardExporterProps {
  snapshot: WeeklyMacroSnapshot;
  whatIfBaseline: { source: "live" | "replay"; date: string };
  evaluation: WhatIfEvaluation;
  analogs: readonly AnalogMatch[];
}

export function RegimeCardExporter({
  snapshot,
  whatIfBaseline,
  evaluation,
  analogs,
}: RegimeCardExporterProps) {
  const { locale, t } = useI18n();
  const [mode, setMode] = useState<RegimeCardMode>("replay");
  const [aspect, setAspect] = useState<RegimeCardAspect>("portrait");
  const [theme, setTheme] = useState<RegimeCardTheme>("dark");
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderRegimeCardToCanvas({
      canvas,
      mode,
      aspect,
      theme,
      locale,
      snapshot,
      evaluation,
      analogs,
      whatIfBaselineSource: whatIfBaseline.source,
      whatIfBaselineDate: whatIfBaseline.date,
    });
  }, [analogs, aspect, evaluation, locale, mode, snapshot, theme, whatIfBaseline]);

  function handleDownload() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = canvas.toDataURL("image/png");
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = mode === "what-if"
      ? `macro-time-machine-${mode}-${whatIfBaseline.source}-${whatIfBaseline.date}-${locale}.png`
      : `macro-time-machine-${mode}-${snapshot.weekEndDate}-${locale}.png`;
    anchor.click();
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[340px_1fr] lg:items-start">
      {/* Left Inspector Rail */}
      <aside className="rounded-2xl border border-[var(--tm-border)] bg-[var(--tm-surface)] p-5">
        <h2 className="font-display text-2xl font-semibold tracking-[-0.032em] text-[var(--tm-ink)]">
          {t("tm.card.title")}
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--tm-ink-secondary)]">
          {t("tm.card.subtitle")}
        </p>

        <div className="mt-5 space-y-5">
          {/* Card Layout */}
          <div className="space-y-2">
            <p className="tm-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--tm-ink-muted)]">
              {t("tm.card.mode")}
            </p>
            <div className="grid gap-1.5">
              {(
                [
                  { id: "replay", label: t("tm.card.modeReplay") },
                  { id: "what-if", label: t("tm.card.modeWhatIf") },
                  { id: "analogs", label: t("tm.card.modeAnalogs") },
                ] as const
              ).map((opt) => {
                const active = mode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMode(opt.id)}
                    className={cn(
                      "rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition-all active:scale-[0.99]",
                      active
                        ? "border-[var(--tm-cta-bg)] bg-[var(--tm-cta-bg)] text-[var(--tm-cta-fg)]"
                        : "border-[var(--tm-border)] bg-[var(--tm-recessed)] text-[var(--tm-ink-secondary)] hover:border-[var(--tm-border-strong)] hover:text-[var(--tm-ink)]",
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Aspect Ratio */}
          <div className="space-y-2">
            <p className="tm-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--tm-ink-muted)]">
              {t("tm.card.aspect")}
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: "portrait", label: t("tm.card.portrait") },
                  { id: "landscape", label: t("tm.card.landscape") },
                ] as const
              ).map((opt) => {
                const active = aspect === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAspect(opt.id)}
                    className={cn(
                      "tm-mono rounded-xl border px-2.5 py-2 text-center text-[11px] font-medium transition-all active:scale-[0.98]",
                      active
                        ? "border-[var(--tm-cta-bg)] bg-[var(--tm-cta-bg)] text-[var(--tm-cta-fg)]"
                        : "border-[var(--tm-border)] bg-[var(--tm-recessed)] text-[var(--tm-ink-secondary)] hover:border-[var(--tm-border-strong)] hover:text-[var(--tm-ink)]",
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Card Theme */}
          <div className="space-y-2">
            <p className="tm-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--tm-ink-muted)]">
              {t("tm.card.theme")}
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: "dark", label: t("tm.card.themeDark") },
                  { id: "light", label: t("tm.card.themeLight") },
                ] as const
              ).map((opt) => {
                const active = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTheme(opt.id)}
                    className={cn(
                      "rounded-xl border px-2.5 py-2 text-center text-xs font-medium transition-all active:scale-[0.98]",
                      active
                        ? "border-[var(--tm-cta-bg)] bg-[var(--tm-cta-bg)] text-[var(--tm-cta-fg)]"
                        : "border-[var(--tm-border)] bg-[var(--tm-recessed)] text-[var(--tm-ink-secondary)] hover:border-[var(--tm-border-strong)] hover:text-[var(--tm-ink)]",
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-full bg-[var(--tm-cta-bg)] px-4 text-xs font-semibold text-[var(--tm-cta-fg)] transition-opacity hover:opacity-90 active:scale-[0.98]"
          >
            <Download className="size-4" />
            <span>{t("tm.card.download")}</span>
          </button>
        </div>
      </aside>

      {/* Right Gallery Preview Stage */}
      <section className="flex min-h-[540px] items-center justify-center rounded-2xl border border-[var(--tm-border)] bg-[var(--tm-recessed)] p-6 sm:p-10">
        <canvas
          ref={canvasRef}
          className={cn(
            "h-auto rounded-2xl border border-[var(--tm-border-strong)] shadow-[0_24px_60px_rgba(0,0,0,0.4)]",
            aspect === "portrait" ? "max-h-[680px] w-auto max-w-full" : "w-full max-w-[820px]",
          )}
        />
      </section>
    </div>
  );
}
