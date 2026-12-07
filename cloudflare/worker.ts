import handler from "vinext/server/app-router-entry";

import { createKvIndicatorCache, runWithWorkerStorage, type WorkerStorageEnv } from "../lib/data/platform-storage";
import { TIME_MACHINE_ARCHIVE_ASSET } from "../lib/time-machine/worker-assets";

import { refreshMacroData, type ProviderKeys } from "./macro-refresh";
import { refreshOptionsScanFromDrive } from "./options-scan-refresh";

export { RequestGate } from "./request-gate";

type WorkerEnv = WorkerStorageEnv & ProviderKeys & NonNullable<Parameters<typeof handler.fetch>[1]>;

const worker = {
  async scheduled(controller: { scheduledTime: number }, env: WorkerEnv) {
    if (!env.CACHE_KV) throw new Error("Macro refresh requires the CACHE_KV binding");
    const results = await Promise.allSettled([
      refreshMacroData({
        cache: createKvIndicatorCache(env.CACHE_KV),
        keys: env,
        scheduledAt: controller.scheduledTime,
      }),
      runWithWorkerStorage(env, async () => {
        const result = await refreshOptionsScanFromDrive(env, controller.scheduledTime);
        if (result !== "outside-window" && result !== "disabled" && result !== "already-current") {
          console.info("Options scan Drive import:", result);
        }
      }),
    ]);
    const errors = results.flatMap((result) => result.status === "rejected" ? [result.reason] : []);
    if (errors.length === 1) throw errors[0];
    if (errors.length > 1) throw new AggregateError(errors, "Scheduled dashboard refreshes failed.");
  },

  async fetch(request: Request, env: WorkerEnv, ctx: Parameters<typeof handler.fetch>[2]) {
    const url = new URL(request.url);
    if (env.ASSETS && url.pathname === "/api/time-machine/history" && ["GET", "HEAD"].includes(request.method)) {
      url.pathname = TIME_MACHINE_ARCHIVE_ASSET;
      url.search = "";
      const archive = await env.ASSETS.fetch(new Request(url, request));
      if (archive.status !== 404) {
        const headers = new Headers(archive.headers);
        headers.set("Cache-Control", "public, max-age=3600, stale-while-revalidate=86400");
        headers.set("X-Methodology-Version", "macro-risk-v2-alpha");
        return new Response(archive.body, { status: archive.status, headers });
      }
    }
    return runWithWorkerStorage(env, () => handler.fetch(request, env, ctx));
  },
};

export default worker;
