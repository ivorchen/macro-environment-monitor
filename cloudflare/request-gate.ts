import { handleOptionsScanStore } from "./options-scan-store";

/**
 * SQLite-backed Durable Object for daily provider quotas.
 * The increment is a single SQL write, so concurrent requests cannot both pass
 * after observing the same previous value. No quota state is stored in KV.
 */
export class RequestGate {
  private readonly sql: { exec(query: string, ...bindings: unknown[]): { toArray(): unknown[] } };

  constructor(state: { storage: { sql: RequestGate["sql"] } }) {
    this.sql = state.storage.sql;
    this.sql.exec(
      "CREATE TABLE IF NOT EXISTS daily_quota (namespace TEXT PRIMARY KEY, day TEXT NOT NULL, used INTEGER NOT NULL)",
    );
  }

  async fetch(request: Request): Promise<Response> {
    if (new URL(request.url).pathname === "/options-scan") {
      return handleOptionsScanStore(request, this.sql);
    }
    if (request.method !== "POST") return new Response("Method Not Allowed", { status: 405 });
    let body: { namespace?: unknown; limit?: unknown } | null;
    try {
      body = await request.json() as typeof body;
    } catch {
      return Response.json({ error: "Invalid JSON" }, { status: 400 });
    }
    const namespace = typeof body?.namespace === "string" ? body.namespace.trim() : "";
    const limit = body?.limit;
    if (!namespace || typeof limit !== "number" || !Number.isSafeInteger(limit) || limit < 1) {
      return Response.json({ error: "namespace and positive limit are required" }, { status: 400 });
    }

    const day = new Date().toISOString().slice(0, 10);
    const rows = this.sql.exec(
      `INSERT INTO daily_quota(namespace, day, used) VALUES (?, ?, 1)
       ON CONFLICT(namespace) DO UPDATE SET
         day = excluded.day,
         used = CASE WHEN daily_quota.day = excluded.day THEN daily_quota.used + 1 ELSE 1 END
       WHERE daily_quota.day <> excluded.day OR daily_quota.used < ?
       RETURNING used`,
      namespace,
      day,
      limit,
    ).toArray();
    const used = (rows[0] as { used?: unknown } | undefined)?.used;
    return Response.json({ allowed: typeof used === "number", used: used ?? limit, limit });
  }
}
