import { createOptionsScanStore } from "../lib/data/options-scan-store";
import { downloadOptionsScanFromDrive, type OptionsScanDriveEnv } from "../lib/data/options-scan-drive";
import { isOptionsScanStale, OPTIONS_SCAN_TIME_ZONE, optionsScanDate, parseOptionsScanReport } from "../lib/options-scan";

const torontoTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: OPTIONS_SCAN_TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function optionsScanLocalMinutes(scheduledAt: number) {
  const [hour, minute] = torontoTime.format(scheduledAt).split(":").map(Number);
  return hour * 60 + minute;
}

export async function refreshOptionsScanFromDrive(env: OptionsScanDriveEnv, scheduledAt: number) {
  const minutes = optionsScanLocalMinutes(scheduledAt);
  if (minutes < 8 * 60 + 45) return "outside-window";
  if (!env.OPTIONS_SCAN_DRIVE_FILE_ID && !env.OPTIONS_SCAN_DRIVE_SERVICE_ACCOUNT_JSON) return "disabled";
  if (!env.OPTIONS_SCAN_DRIVE_FILE_ID || !env.OPTIONS_SCAN_DRIVE_SERVICE_ACCOUNT_JSON) {
    throw new Error("Options scan Drive import requires both the file ID and service account credentials.");
  }

  const store = createOptionsScanStore();
  if (!store) throw new Error("Options scan Drive import requires report storage.");

  const now = new Date(scheduledAt);
  const today = optionsScanDate(now);
  if (minutes > 9 * 60 + 30) {
    const stored = await store.get();
    if (stored && typeof stored === "object" && "reportDate" in stored && stored.reportDate === today) {
      return "already-current";
    }
  }
  const report = parseOptionsScanReport(await downloadOptionsScanFromDrive(env));
  const generatedAt = report.generatedAt;
  if (report.reportDate !== today || isOptionsScanStale(report, now)) return "waiting-for-today";
  if (!generatedAt || Date.parse(generatedAt) > scheduledAt + 5 * 60_000) {
    throw new Error("The Drive report has a future generation timestamp.");
  }

  return store.publish({ ...report, generatedAt });
}
