export const TIME_MACHINE_ARCHIVE_ASSET = "/_internal/time-machine/history.json";
export const WEEKLY_BASELINE_DIRECTORY = "/_internal/time-machine/baselines";

export const weeklyBaselineAsset = (week: string) => `${WEEKLY_BASELINE_DIRECTORY}/${week}.json`;
