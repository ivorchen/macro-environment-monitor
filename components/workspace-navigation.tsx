"use client";

import { Menu, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useI18n, type MessageKey } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type WorkspaceOption<Value extends string> = {
  value: Value;
  label: MessageKey;
  icon?: LucideIcon;
};

export function WorkspaceNavigation<Value extends string>({
  options,
  value,
  onValueChange,
  tabClassName,
  enabled = true,
  children,
}: {
  options: readonly WorkspaceOption<Value>[];
  value: Value;
  onValueChange: (value: Value) => void;
  tabClassName: string;
  enabled?: boolean;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const activeOption = options.find((option) => option.value === value);
  const label = t(activeOption?.label ?? "nav.primary");

  return (
    <>
      {enabled && (
        <TabsList
          aria-label={t("nav.primary")}
          className="nav-pills h-auto max-w-full bg-[var(--tm-mat)] p-[3px] shadow-none"
        >
          {options.map(({ value, label, icon: Icon }) => (
            <TabsTrigger
              key={value}
              value={value}
              className={cn(
                "rounded-full border border-transparent font-medium text-[var(--tm-ink-secondary)] shadow-none transition-all hover:text-[var(--tm-ink)] data-[state=active]:border-[var(--tm-border-strong)] data-[state=active]:bg-[var(--tm-pill-active)] data-[state=active]:text-[var(--tm-ink)] data-[state=active]:shadow-xs",
                tabClassName,
              )}
            >
              {Icon && <Icon className="size-3.5" aria-hidden="true" />}
              {t(label)}
            </TabsTrigger>
          ))}
        </TabsList>
      )}

      <div className="workspace-nav-actions flex max-w-full flex-nowrap items-center gap-1.5">
        {children}
        {enabled && (
          <div className="workspace-nav-mobile min-w-0 max-w-full">
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="ctrl-pill size-10 min-h-10 justify-center px-0!"
                  aria-label={`${t("nav.primary")}: ${label}`}
                >
                  <Menu className="size-5" aria-hidden="true" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                sideOffset={8}
                collisionPadding={12}
                className="workspace-nav-mobile z-[60] max-w-[var(--radix-dropdown-menu-content-available-width)] rounded-2xl border-[var(--tm-border-strong)] bg-[var(--tm-elevated)] p-1.5 text-[var(--tm-ink)] shadow-[var(--tm-shadow-float)]"
              >
                <DropdownMenuRadioGroup value={value}>
                  {options.map(({ value, label }) => (
                    <DropdownMenuRadioItem
                      key={value}
                      value={value}
                      onSelect={() => onValueChange(value)}
                      className="min-h-10 cursor-pointer rounded-xl pr-3 text-xs data-[state=checked]:text-[var(--tm-accent)]"
                    >
                      {t(label)}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>
    </>
  );
}
