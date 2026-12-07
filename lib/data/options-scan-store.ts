import "server-only";

import type { OptionsScanReport } from "../options-scan";
import { getWorkerStorage } from "./platform-storage";
import { redisClient } from "./redis-cache";

export const OPTIONS_SCAN_RETENTION_SECONDS = 8 * 24 * 60 * 60;

type Publication = "created" | "unchanged" | "conflict";
type PublishedScan = OptionsScanReport & { generatedAt: string };

type OptionsScanStore = {
  get(): Promise<unknown>;
  publish(report: PublishedScan): Promise<Publication>;
};

const publishIfNewer = `
local stored = redis.call("GET", KEYS[1])
if stored then
  if stored == ARGV[2] then return "unchanged" end
  local valid, previous = pcall(cjson.decode, stored)
  if valid and type(previous) == "table" and type(previous.generatedAt) == "string" then
    if previous.generatedAt >= ARGV[1] then return "conflict" end
  end
end
redis.call("SET", KEYS[1], ARGV[2], "EX", ARGV[3])
return "created"
`;

export function createOptionsScanStore(): OptionsScanStore | undefined {
  const worker = getWorkerStorage();
  if (worker) {
    const namespace = worker.REQUEST_GATE;
    if (!namespace) return undefined;
    const object = namespace.get(namespace.idFromName("macro-monitor-options-scan"));
    const url = "https://options-scan-store/options-scan";
    return {
      async get() {
        const response = await object.fetch(url);
        if (response.status === 404) return null;
        if (!response.ok) throw new Error("Options report storage read failed.");
        return response.json();
      },
      async publish(report) {
        const response = await object.fetch(url, {
          method: "POST",
          body: JSON.stringify({
            generatedAt: report.generatedAt,
            payload: JSON.stringify(report),
            expiresAt: Date.now() + OPTIONS_SCAN_RETENTION_SECONDS * 1_000,
          }),
        });
        if (response.status === 409) return "conflict";
        if (response.status === 200) return "unchanged";
        if (response.status === 201) return "created";
        throw new Error("Options report storage write failed.");
      },
    };
  }

  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) return undefined;
  const key = `${process.env.REDIS_KEY_PREFIX ?? "macro-monitor"}:options-scan:v1:latest`;
  return {
    async get() {
      const value = await (await redisClient(redisUrl)).get(key);
      return value ? JSON.parse(value) : null;
    },
    async publish(report) {
      const result = await (await redisClient(redisUrl)).eval(publishIfNewer, {
        keys: [key],
        arguments: [report.generatedAt, JSON.stringify(report), String(OPTIONS_SCAN_RETENTION_SECONDS)],
      });
      if (result === "created" || result === "unchanged" || result === "conflict") return result;
      throw new Error("Options report storage write failed.");
    },
  };
}
