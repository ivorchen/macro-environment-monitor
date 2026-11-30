"use client";

import type { ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export type GallerySelectOption = {
  value: string;
  label: string;
  badge?: string;
};

type GallerySelectProps = {
  id?: string;
  value: string;
  onValueChange: (value: string) => void;
  options: GallerySelectOption[];
  label: string;
  ariaLabel?: string;
  icon?: ReactNode;
  variant?: "pill" | "field";
  mono?: boolean;
  align?: "start" | "center" | "end";
  highlighted?: boolean;
  className?: string;
  contentClassName?: string;
};

export function GallerySelect({
  id,
  value,
  onValueChange,
  options,
  label,
  ariaLabel,
  icon,
  variant = "pill",
  mono = false,
  align,
  highlighted = false,
  className,
  contentClassName,
}: GallerySelectProps) {
  const resolvedAlign = align ?? (variant === "pill" ? "end" : "start");
  const selectedOption = options.find((option) => option.value === value);
  const selectedLabel = selectedOption?.label ?? value;

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          id={id}
          type="button"
          aria-label={ariaLabel ?? label}
          title={ariaLabel ?? label}
          className={cn(
            "group inline-flex items-center justify-between gap-2 border border-[var(--tm-border-strong)] bg-[var(--tm-elevated)] px-3 text-xs font-medium text-[var(--tm-ink)] transition-colors hover:border-[var(--tm-accent)]/60 hover:bg-[var(--tm-mat)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tm-accent)]/35",
            variant === "pill" ? "h-8 rounded-full" : "h-9 w-full rounded-xl",
            highlighted && "border-[var(--tm-accent)]/50 bg-[var(--tm-accent-soft)]",
            className,
          )}
        >
          <span className="flex min-w-0 items-center gap-2">
            {icon}
            <span className={cn("truncate", mono && "tm-mono")}>{selectedLabel}</span>
          </span>
          <ChevronDown
            className="size-3.5 shrink-0 text-[var(--tm-ink-muted)] transition-transform duration-150 group-data-[state=open]:rotate-180"
            aria-hidden="true"
          />
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align={resolvedAlign}
        sideOffset={8}
        className={cn(
          "min-w-[168px] max-h-72 overflow-y-auto rounded-2xl border border-[var(--tm-border-strong)] bg-[var(--tm-elevated)]/95 p-1.5 text-[var(--tm-ink)] backdrop-blur-xl shadow-[var(--tm-shadow-float)]",
          contentClassName,
        )}
      >
        <DropdownMenuLabel className="flex items-center gap-2 px-2.5 py-1.5 tm-mono text-[10px] font-medium uppercase tracking-[0.12em] text-[var(--tm-ink-muted)]">
          <span className="eyebrow-dot" aria-hidden="true" />
          {label}
        </DropdownMenuLabel>

        {options.map((option) => {
          const active = option.value === value;
          return (
            <DropdownMenuItem
              key={option.value}
              onSelect={() => onValueChange(option.value)}
              className={cn(
                "flex cursor-pointer items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium transition-colors focus:bg-[var(--tm-mat)] focus:text-[var(--tm-ink)]",
                active && "bg-[var(--tm-accent-soft)] text-[var(--tm-ink)]",
                mono && "tm-mono",
              )}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                {option.badge && (
                  <span className="tm-mono inline-grid h-5 min-w-7 shrink-0 place-items-center rounded-md border border-[var(--tm-border)] bg-[var(--tm-mat)] px-1 text-[10px] font-medium text-[var(--tm-ink-secondary)]">
                    {option.badge}
                  </span>
                )}
                <span className="truncate">{option.label}</span>
              </span>
              {active && <Check className="size-3.5 shrink-0 text-[var(--tm-accent)]" aria-hidden="true" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
