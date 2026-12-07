type Sql = { exec(query: string, ...bindings: unknown[]): { toArray(): unknown[] } };

export async function handleOptionsScanStore(request: Request, sql: Sql): Promise<Response> {
  sql.exec(`CREATE TABLE IF NOT EXISTS options_scan (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    generated_at TEXT NOT NULL,
    payload TEXT NOT NULL,
    expires_at INTEGER NOT NULL
  )`);

  if (request.method === "GET") {
    sql.exec("DELETE FROM options_scan WHERE expires_at <= ?", Date.now());
    const [current] = sql.exec("SELECT payload FROM options_scan WHERE id = 1").toArray() as { payload: string }[];
    return current
      ? new Response(current.payload, { headers: { "Content-Type": "application/json" } })
      : new Response(null, { status: 404 });
  }

  if (request.method !== "POST") return new Response(null, { status: 405 });

  const { generatedAt, payload, expiresAt } = await request.json() as {
    generatedAt: string;
    payload: string;
    expiresAt: number;
  };
  const written = sql.exec(
    `INSERT INTO options_scan(id, generated_at, payload, expires_at) VALUES (1, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       generated_at = excluded.generated_at, payload = excluded.payload, expires_at = excluded.expires_at
     WHERE options_scan.expires_at <= ? OR options_scan.generated_at < excluded.generated_at
     RETURNING id`,
    generatedAt,
    payload,
    expiresAt,
    Date.now(),
  ).toArray();
  if (written.length) return new Response(null, { status: 201 });

  const [current] = sql.exec("SELECT payload FROM options_scan WHERE id = 1").toArray() as { payload: string }[];
  return new Response(null, { status: current?.payload === payload ? 200 : 409 });
}
