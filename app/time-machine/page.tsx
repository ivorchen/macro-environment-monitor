import type { Metadata } from "next";
import { Suspense } from "react";

import { SiteFooter } from "@/components/site-footer";
import { TimeMachineWorkspace } from "@/components/time-machine/time-machine-workspace";
import { I18nProvider } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "Macro Time Machine — Macro Environment Monitor",
  description:
    "Interactive 25+ year historical macro crisis replay, What-If regime stress simulator, and de-clustered analog explorer.",
};

export default function TimeMachinePage() {
  return (
    <I18nProvider>
      <Suspense fallback={null}>
        <TimeMachineWorkspace />
      </Suspense>
      <SiteFooter />
    </I18nProvider>
  );
}
