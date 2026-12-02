import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import type { WeeklyRiskBaseline } from "../lib/risk-score";
import type { EpisodesFilePayload, TimeMachineDataset } from "../lib/time-machine/types";
import {
  TIME_MACHINE_ARCHIVE_ASSET,
  WEEKLY_BASELINE_DIRECTORY,
  weeklyBaselineAsset,
} from "../lib/time-machine/worker-assets";
import { isoWeekKey } from "../lib/weekly-baseline";

function outputPath(asset: string) {
  return path.join("dist/client", asset);
}

async function main() {
  const [datasetSource, episodeSource] = await Promise.all([
    readFile("data/history-v2-alpha.json", "utf8"),
    readFile("data/episodes.json", "utf8"),
  ]);
  const dataset = JSON.parse(datasetSource) as TimeMachineDataset;
  const { episodes, annotations } = JSON.parse(episodeSource) as EpisodesFilePayload;
  const baselines = new Map<string, WeeklyRiskBaseline>();
  for (const snapshot of dataset.snapshots) {
    const date = new Date(`${snapshot.weekEndDate}T00:00:00Z`);
    baselines.set(isoWeekKey(date), {
      weekEndDate: snapshot.weekEndDate,
      score: snapshot.score.composite,
      pillars: Object.fromEntries(Object.entries(snapshot.score.pillars).map(([id, pillar]) => [id, pillar?.score ?? null])),
    });
  }

  await mkdir(outputPath(WEEKLY_BASELINE_DIRECTORY), { recursive: true });
  await writeFile(outputPath(TIME_MACHINE_ARCHIVE_ASSET), JSON.stringify({ dataset, episodes, annotations }));
  for (const [week, baseline] of baselines) {
    await writeFile(outputPath(weeklyBaselineAsset(week)), JSON.stringify(baseline));
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
