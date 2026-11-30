import "server-only";

import { readFile } from "node:fs/promises";
import path from "node:path";
import { gzipSync } from "node:zlib";

import type {
  EpisodesFilePayload,
  TimeMachineDataset,
  TimeMachineHistoryApiResponse,
} from "./types";

export interface CachedHistoryPayload {
  data: TimeMachineHistoryApiResponse;
  jsonBytes: Buffer;
  gzipBytes: Buffer;
}

let cachedPayload: CachedHistoryPayload | null = null;

export async function loadTimeMachineHistory(): Promise<TimeMachineHistoryApiResponse> {
  const loaded = await loadTimeMachineHistoryBundle();
  return loaded.data;
}

export async function loadTimeMachineHistoryBundle(): Promise<CachedHistoryPayload> {
  if (cachedPayload) {
    return cachedPayload;
  }

  const dataDir = path.resolve(process.cwd(), "data");
  const [datasetRaw, episodesRaw] = await Promise.all([
    readFile(path.join(dataDir, "history-v2-alpha.json"), "utf8"),
    readFile(path.join(dataDir, "episodes.json"), "utf8"),
  ]);

  const dataset = JSON.parse(datasetRaw) as TimeMachineDataset;
  const episodesFile = JSON.parse(episodesRaw) as EpisodesFilePayload;
  const data: TimeMachineHistoryApiResponse = {
    dataset,
    episodes: episodesFile.episodes,
    annotations: episodesFile.annotations,
  };

  const jsonBytes = Buffer.from(JSON.stringify(data), "utf8");
  const gzipBytes = gzipSync(jsonBytes, { level: 6 });

  cachedPayload = {
    data,
    jsonBytes,
    gzipBytes,
  };
  return cachedPayload;
}
