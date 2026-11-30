import { describe, expect, it, vi } from "vitest";

import { generateMarketNewsWithGemini } from "./gemini-news";

describe("Gemini Google Search market-news generator", () => {
  it("requests Google Search grounding, keeps item URLs, and sorts newest first", async () => {
    const now = new Date("2026-11-28T22:00:00.000Z");
    const fetchMock = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: [
                      "```json",
                      JSON.stringify({
                        items: [
                          {
                            headline: "Fed officials weigh inflation persistence ahead of December",
                            summary: "Treasury yields steadied as policymakers emphasized data dependence.",
                            source: "Reuters",
                            publishedAt: "2026-11-28T12:00:00Z",
                            url: "https://www.reuters.com/markets/fed-inflation-test",
                            category: "Macro",
                            translations: {
                              "zh-CN": { headline: "美联储官员评估通胀粘性", summary: "美债收益率趋稳。", category: "宏观" },
                              "zh-TW": { headline: "聯準會官員評估通膨黏性", summary: "美債殖利率趨穩。", category: "宏觀" },
                            },
                          },
                          {
                            headline: "AI chipmakers rally as cloud hyperscalers boost capex plans",
                            summary: "Semiconductor leaders climbed following strong data-center accelerator demand.",
                            source: "Bloomberg",
                            publishedAt: "2026-11-28T18:30:00Z",
                            url: "https://www.bloomberg.com/markets/ai-capex",
                            category: "Semiconductors",
                            translations: {
                              "zh-CN": { headline: "AI芯片股随云巨头加码资本开支走高", summary: "算力需求推动半导体板块上行。", category: "半导体" },
                              "zh-TW": { headline: "AI晶片股隨雲巨頭加碼資本開支走高", summary: "算力需求推動半導體板塊上行。", category: "半導體" },
                            },
                          },
                          {
                            headline: "Unverified publisher URL should be omitted",
                            summary: "This item has no matching grounding support.",
                            source: "Unknown Publisher",
                            publishedAt: "2026-11-28T17:00:00Z",
                            url: "",
                            category: "Tech",
                          },
                          {
                            headline: "Missing publication time should be omitted",
                            summary: "Grounding exists but the publication time is unknown.",
                            source: "Reuters",
                            url: "https://www.bloomberg.com/markets/unknown-time",
                            category: "Macro",
                          },
                          {
                            headline: "Invalid publication time should be omitted",
                            summary: "Grounding exists but the publication time is invalid.",
                            source: "Bloomberg",
                            publishedAt: "not-a-date",
                            url: "https://www.bloomberg.com/markets/invalid-time",
                            category: "Tech",
                          },
                        ],
                      }),
                      "```",
                    ].join("\n"),
                  },
                ],
              },
              groundingMetadata: {
                groundingChunks: [
                  {
                    web: {
                      title: "reuters.com",
                      uri: "https://vertexaisearch.cloud.google.com/grounding-api-redirect/reuters-1",
                    },
                  },
                  {
                    web: {
                      title: "bloomberg.com",
                      uri: "https://vertexaisearch.cloud.google.com/grounding-api-redirect/bloomberg-2",
                    },
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    const feed = await generateMarketNewsWithGemini({
      apiKey: "test-gemini-key",
      now,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [requestUrl, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(requestUrl).toContain("models/gemini-2.5-flash:generateContent");
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe("test-gemini-key");
    const reqBody = JSON.parse(String(init.body));
    expect(reqBody.tools).toEqual([{ google_search: {} }]);

    expect(feed.model).toBe("gemini-2.5-flash");
    expect(feed.items).toHaveLength(2);
    expect(feed.items[0].category).toBe("Semiconductors");
    expect(feed.items[0].url).toBe("https://www.bloomberg.com/markets/ai-capex");
    expect(feed.items[1].category).toBe("Macro");
    expect(feed.items[0].translations["zh-CN"].category).toBe("半导体");
  });
});
