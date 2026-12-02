import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { expect, it } from "vitest";

import { RequestGate } from "./request-gate";

it("admits exactly the daily limit across simultaneous requests", async () => {
  const database = new DatabaseSync(":memory:");
  try {
    const gate = new RequestGate({ storage: { sql: {
      exec(query, ...bindings) {
        const rows = database.prepare(query).all(...bindings as SQLInputValue[]);
        return { toArray: () => rows };
      },
    } } });
    const acquire = (namespace: string) => gate.fetch(new Request("https://request-gate/increment", {
      method: "POST",
      body: JSON.stringify({ namespace, limit: 3 }),
    })).then(response => response.json());

    const attempts = await Promise.all(Array.from({ length: 10 }, () => acquire("test")));
    expect(attempts.filter(result => result.allowed)).toHaveLength(3);
    expect(await acquire("test")).toEqual({ allowed: false, used: 3, limit: 3 });
    expect(await acquire("other")).toEqual({ allowed: true, used: 1, limit: 3 });

    database.exec("UPDATE daily_quota SET day = '2000-01-01'");
    expect(await acquire("test")).toEqual({ allowed: true, used: 1, limit: 3 });
  } finally {
    database.close();
  }
});
