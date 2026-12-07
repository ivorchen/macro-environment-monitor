import "server-only";

import type { DailyInsightStore, IndicatorDataCache, RequestGate } from "./cache";
import {
  createWorkerDailyInsightStore,
  createWorkerDailyRequestGate,
  createWorkerIndicatorCache,
  getWorkerStorage,
} from "./platform-storage";

type IndicatorRedisClient = {
  isOpen: boolean;
  isReady: boolean;
  get(key: string): Promise<string | null>;
  set(
    key: string,
    value: string,
    options: { EX: number; NX?: boolean },
  ): Promise<string | null>;
  eval(script: string, options: { keys: string[]; arguments: string[] }): Promise<unknown>;
  incr(key: string): Promise<number>;
  expire(key: string, seconds: number): Promise<number>;
};

type RedisConnectionHandle = {
  url: string;
  client: IndicatorRedisClient;
  promise: Promise<IndicatorRedisClient>;
};

const globalForRedis = globalThis as typeof globalThis & {
  macroMonitorRedisConnection?: RedisConnectionHandle;
};

export async function redisClient(redisUrl: string) {
  const current = globalForRedis.macroMonitorRedisConnection;
  if (current && current.url === redisUrl && current.client.isOpen) {
    return current.promise;
  }

  // Import the TCP client only for Docker and Node requests.
  const { createClient } = await import("redis");
  const connectedWhileLoading = globalForRedis.macroMonitorRedisConnection;
  if (connectedWhileLoading?.url === redisUrl && connectedWhileLoading.client.isOpen) {
    return connectedWhileLoading.promise;
  }
  const rawClient = createClient({
    url: redisUrl,
    socket: {
      connectTimeout: 2_000,
      reconnectStrategy: (retries) => (retries > 3 ? false : Math.min(retries * 200, 1_000)),
    },
  });
  const client = rawClient as unknown as IndicatorRedisClient;

  const handle: RedisConnectionHandle = {
    url: redisUrl,
    client,
    promise: Promise.resolve(client),
  };

  const clearIfCurrent = () => {
    if (globalForRedis.macroMonitorRedisConnection === handle) {
      globalForRedis.macroMonitorRedisConnection = undefined;
    }
  };

  rawClient.on("end", clearIfCurrent);
  rawClient.on("error", () => {
    if (!client.isOpen) clearIfCurrent();
  });

  handle.promise = rawClient
    .connect()
    .then(() => client)
    .catch((error) => {
      clearIfCurrent();
      throw error;
    });

  globalForRedis.macroMonitorRedisConnection = handle;
  return handle.promise;
}

export function createRedisIndicatorCache(
  redisUrl = process.env.REDIS_URL,
  keyPrefix = process.env.REDIS_KEY_PREFIX ?? "macro-monitor",
): IndicatorDataCache | undefined {
  if (getWorkerStorage()) return createWorkerIndicatorCache();
  if (!redisUrl) return undefined;

  return {
    backend: "redis",
    async get<T>(key: string) {
      try {
        const value = await (await redisClient(redisUrl)).get(`${keyPrefix}:${key}`);
        return value ? JSON.parse(value) as T : null;
      } catch {
        return null;
      }
    },
    async set<T>(key: string, value: T, ttlSeconds: number) {
      try {
        await (await redisClient(redisUrl)).set(`${keyPrefix}:${key}`, JSON.stringify(value), {
          EX: ttlSeconds,
        });
      } catch {
        // Redis is an optimization; source reads remain the availability fallback.
      }
    },
  };
}

export function createRedisDailyInsightStore(
  redisUrl = process.env.REDIS_URL,
  keyPrefix = process.env.REDIS_KEY_PREFIX ?? "macro-monitor",
): DailyInsightStore | undefined {
  if (getWorkerStorage()) return createWorkerDailyInsightStore();
  if (!redisUrl) return undefined;

  const key = (value: string) => `${keyPrefix}:${value}`;
  return {
    backend: "redis",
    async get<T>(cacheKey: string) {
      try {
        const value = await (await redisClient(redisUrl)).get(key(cacheKey));
        return value ? JSON.parse(value) as T : null;
      } catch {
        return null;
      }
    },
    async set<T>(cacheKey: string, value: T, ttlSeconds: number) {
      try {
        await (await redisClient(redisUrl)).set(key(cacheKey), JSON.stringify(value), {
          EX: ttlSeconds,
        });
      } catch {
        // Allow callers to return newly generated content if Redis restarts mid-request.
      }
    },
  };
}

export function createRedisDailyRequestGate(
  namespace: string,
  limit: number,
  redisUrl = process.env.REDIS_URL,
  keyPrefix = process.env.REDIS_KEY_PREFIX ?? "macro-monitor",
): RequestGate | undefined {
  if (getWorkerStorage()) return createWorkerDailyRequestGate(namespace, limit);
  if (!redisUrl) return undefined;

  return async () => {
    try {
      const date = new Date().toISOString().slice(0, 10);
      const key = `${keyPrefix}:request-budget:${namespace}:${date}`;
      const client = await redisClient(redisUrl);
      const used = await client.incr(key);
      if (used === 1) await client.expire(key, 48 * 60 * 60);
      return { allowed: used <= limit, used, limit };
    } catch {
      // Fail closed: an unavailable quota ledger must never cause unbounded provider calls.
      return { allowed: false, used: limit, limit };
    }
  };
}
