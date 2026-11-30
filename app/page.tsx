import { SiteFooter } from "@/components/site-footer";
import { MacroDashboard } from "@/components/macro-dashboard";
import { I18nProvider } from "@/lib/i18n";

export default function Home() {
  return <I18nProvider><MacroDashboard /><SiteFooter /></I18nProvider>;
}
