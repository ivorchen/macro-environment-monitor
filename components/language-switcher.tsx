"use client";

import { Check, ChevronDown, Languages } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SUPPORTED_LOCALES, useI18n, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const LOCALE_CODE: Record<Locale, string> = {
  en: "EN",
  "zh-CN": "简",
  "zh-TW": "繁",
};

export function LanguageSwitcher() {
  const { locale, setLocale, t } = useI18n();

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="ctrl-pill group gap-1.5"
          aria-label={t("language.label")}
          title={t("language.label")}
        >
          <Languages className="size-3.5 shrink-0 text-[var(--tm-ink-muted)]" aria-hidden="true" />
          <span className="hidden sm:inline">{t(`language.${locale}`)}</span>
          <ChevronDown
            className="hidden size-3 shrink-0 text-[var(--tm-ink-muted)] transition-transform duration-150 group-data-[state=open]:rotate-180 sm:block"
            aria-hidden="true"
          />
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        sideOffset={8}
        className="min-w-[184px] rounded-2xl border border-[var(--tm-border-strong)] bg-[var(--tm-elevated)]/95 p-1.5 text-[var(--tm-ink)] backdrop-blur-xl shadow-[var(--tm-shadow-float)]"
      >
        <DropdownMenuLabel className="flex items-center gap-2 px-2.5 py-1.5 tm-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--tm-ink-muted)]">
          <span className="eyebrow-dot" aria-hidden="true" />
          {t("language.label")}
        </DropdownMenuLabel>

        {SUPPORTED_LOCALES.map((option) => {
          const active = option === locale;
          return (
            <DropdownMenuItem
              key={option}
              onSelect={() => setLocale(option)}
              className={cn(
                "flex cursor-pointer items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium transition-colors focus:bg-[var(--tm-mat)] focus:text-[var(--tm-ink)]",
                active && "bg-[var(--tm-accent-soft)] text-[var(--tm-ink)]",
              )}
            >
              <span className="flex items-center gap-2.5">
                <span className="tm-mono inline-grid h-5 w-7 place-items-center rounded-md border border-[var(--tm-border)] bg-[var(--tm-mat)] text-[10px] font-medium text-[var(--tm-ink-secondary)]">
                  {LOCALE_CODE[option]}
                </span>
                <span>{t(`language.${option}`)}</span>
              </span>
              {active && <Check className="size-3.5 text-[var(--tm-accent)]" aria-hidden="true" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
