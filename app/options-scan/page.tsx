import type { Metadata } from "next";

import { SiteFooter } from "@/components/site-footer";
import { MacroDashboard } from "@/components/macro-dashboard";
import { I18nProvider } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "Options Scan — Macro Environment Monitor",
  description: "Daily ranked U.S. call and put setups with macro context and explicit invalidation.",
};

export default function OptionsScanPage() {
  return (
    <I18nProvider>
      <MacroDashboard />
      <SiteFooter />
    </I18nProvider>
  );
}
