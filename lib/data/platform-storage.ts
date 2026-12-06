import { AsyncLocalStorage } from "node:async_hooks";

import type { DailyInsightStore, IndicatorDataCache, RequestGate } from "./cache";
import type { OptionsScanDriveEnv } from "./options-scan-drive";

/** The small subset of Cloudflare bindings used by the application. */
export type WorkerKVNamespace = {
  get<T = unknown>(keys: readonly string[], type: "json"): Promise<Map<string, T | null>>;
  get<T = unknown>(key: string, type: "json"): Promise<T | null>;
  get(key: string, type?: "text"): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
};

export type WorkerDurableObjectNamespace = {
  get(id: unknown): { fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> };
  idFromName(name: string): unknown;
};

export type WorkerStorageEnv = OptionsScanDriveEnv & {
  CACHE_KV?: WorkerKVNamespace;
  REQUEST_GATE?: WorkerDurableObjectNamespace;
  ASSETS?: { fetch(request: Request): Promise<Response> };
};

const storageContext = new AsyncLocalStorage<WorkerStorageEnv>();

/** Makes Worker bindings available to route handlers without changing their contracts. */
export function runWithWorkerStorage<T>(env: WorkerStorageEnv, callback: () => T): T {
  return storageContext.run(env, callback);
}

export function getWorkerStorage(): WorkerStorageEnv | undefined {
  return storageContext.getStore();
}

function kvKey(prefix: string, key: string) {
  return `${prefix}:${key}`;
}

export function createKvIndicatorCache(
  namespace: WorkerKVNamespace,
  keyPrefix = "macro-monitor",
): IndicatorDataCache {
  return {
    backend: "kv",
    async get<T>(key: string) {
      try {
        return await namespace.get<T>(kvKey(keyPrefix, key), "json");
      } catch {
        return null;
      }
    },
    async set<T>(key: string, value: T, ttlSeconds: number) {
      try {
        await namespace.put(kvKey(keyPrefix, key), JSON.stringify(value), { expirationTtl: Math.max(ttlSeconds, 60) });
      } catch {
        // KV is an optimization; source reads remain the availability fallback.
      }
    },
    async getMany<T>(keys: readonly string[]) {
      if (keys.length === 0) return new Map<string, T | null>();
      try {
        const values = await namespace.get<T>(keys.map((key) => kvKey(keyPrefix, key)), "json");
        return new Map(keys.map((key) => [key, values.get(kvKey(keyPrefix, key)) ?? null]));
      } catch {
        return new Map(keys.map((key) => [key, null]));
      }
    },
  };
}

export function createDurableObjectRequestGate(
  namespace: WorkerDurableObjectNamespace,
  gateNamespace: string,
  limit: number,
): RequestGate {
  return async () => {
    try {
      const id = namespace.idFromName("macro-monitor-request-gate");
      const response = await namespace.get(id).fetch("https://request-gate/increment", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ namespace: gateNamespace, limit }),
      });
      if (!response.ok) return { allowed: false, used: limit, limit };
      const result = await response.json() as { allowed?: boolean; used?: number; limit?: number };
      return {
        allowed: result.allowed === true,
        used: typeof result.used === "number" ? result.used : limit,
        limit: typeof result.limit === "number" ? result.limit : limit,
      };
    } catch {
      // Quotas fail closed when the Durable Object is unavailable.
      return { allowed: false, used: limit, limit };
    }
  };
}

export function createWorkerIndicatorCache(): IndicatorDataCache | undefined {
  const env = getWorkerStorage();
  return env?.CACHE_KV ? createKvIndicatorCache(env.CACHE_KV) : undefined;
}

export function createWorkerDailyInsightStore(): DailyInsightStore | undefined {
  return createWorkerIndicatorCache();
}

export function createWorkerDailyRequestGate(namespace: string, limit: number): RequestGate | undefined {
  const env = getWorkerStorage();
  return env?.REQUEST_GATE ? createDurableObjectRequestGate(env.REQUEST_GATE, namespace, limit) : undefined;
}
