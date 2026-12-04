import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/data/market-insight", async () => {
  return await import("../../../../lib/data/market-insight");
});
vi.mock("@/lib/standalone-macro-prompt", async () => {
  return await import("../../../../lib/standalone-macro-prompt");
});

describe("GET /api/market-insight/prompt", () => {
  it("returns the standalone macro prompt localized for zh-CN", async () => {
    const { GET } = await import("./route");
    const response = await GET(new Request("http://localhost:3000/api/market-insight/prompt?locale=zh-CN"));

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");

    const body = (await response.json()) as {
      prompt: string;
      reportDate: string;
      generatedAt: string;
      locale: string;
    };
    expect(body.locale).toBe("zh-CN");
    expect(body.prompt).toContain("Simplified Chinese");
    expect(body.prompt).toContain("Capital Flows & Sector Rotation");
    expect(body.prompt).not.toContain("Macro Environment Monitor");
  });

  it("falls back to English for unsupported locale query values", async () => {
    const { GET } = await import("./route");
    const response = await GET(new Request("http://localhost:3000/api/market-insight/prompt?locale=fr"));

    expect(response.status).toBe(200);
    const body = (await response.json()) as { locale: string; prompt: string };
    expect(body.locale).toBe("en");
    expect(body.prompt).toContain("clear, concise English");
  });
});
