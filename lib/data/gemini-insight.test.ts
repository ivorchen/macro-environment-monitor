import { describe, expect, it, vi } from "vitest";

import { generateMarketInsightWithGemini, type GeminiInsightContext } from "./gemini-insight";

const baseContext: GeminiInsightContext = {
  reportDate: "2026-11-28",
  generatedAt: "2026-11-28T18:00:00.000Z",
  riskScore: {
    generatedAt: "2026-11-28T18:00:00.000Z",
    methodologyVersion: "macro-risk-v2-alpha",
    score: 57,
    zone: "mixed",
    coverage: 94,
    components: [
      {
        id: "credit",
        weight: 15,
        score: 68,
        contribution: 8.16,
        observationDate: "2026-11-26",
        inputsUsed: 2,
        inputsExpected: 2,
        rationale: "HY spreads remain tight.",
      },
    ],
  },
  readings: [
    {
      id: "hy-oas",
      pillarId: "credit",
      indicator: "HY OAS",
      provider: "FRED",
      providerShort: "FRED",
      value: 3.12,
      displayValue: "3.12%",
      unit: "%",
      transformation: "Latest",
      observationDate: "2026-11-26",
      fetchedAt: "2026-11-28T18:00:00.000Z",
      freshness: "fresh",
      sourceUrl: "https://fred.stlouisfed.org/series/BAMLH0A0HYM2",
      seriesId: "BAMLH0A0HYM2",
    },
  ],
  nfci: {
    generatedAt: "2026-11-28T18:00:00.000Z",
    year: 2026,
    seriesId: "NFCI",
    source: "Federal Reserve Bank of St. Louis (FRED)",
    sourceUrl: "https://fred.stlouisfed.org/series/NFCI",
    frequency: "weekly",
    points: [{ date: "2026-11-20", value: -0.44 }],
    statistics: {
      latest: { date: "2026-11-20", value: -0.44 },
      ytdStart: { date: "2026-01-02", value: -0.35 },
      ytdHigh: { date: "2026-04-03", value: -0.25 },
      ytdLow: { date: "2026-11-20", value: -0.44 },
      ytdChange: -0.09,
      fourWeekChange: -0.04,
      direction: "loosening",
    },
    observationDate: "2026-11-20",
    freshness: "fresh",
    cache: { backend: "redis", status: "hit" },
  },
};

describe("generateMarketInsightWithGemini", () => {
  it("sends structured JSON prompt to Gemini and validates trilingual output", async () => {
    const modelOutput = {
      brief: "Calm credit spreads offset cautious rates at a 57 composite risk score.",
      detailed: {
        headline: "Mixed signals persist beneath tight credit spreads",
        overview: "Credit remains supportive while financial conditions stay loose.",
        keySignals: [
          "Composite macro risk sits at 57 (Mixed signals).",
          "HY OAS stands at 3.12% on Nov 26.",
          "NFCI loosened by -0.04 over four weeks to -0.44.",
        ],
        risks: ["Rates pillar pressure.", "Potential backward data revisions."],
        watchNext: ["Next HY OAS close.", "Upcoming payrolls release."],
      },
      translations: {
        "zh-CN": {
          brief: "平稳的信用利差部分对冲了利率谨慎信号，综合风险评分为 57。",
          detailed: {
            headline: "信用利差保持平稳但整体信号依然分化",
            overview: "信用环境提供支撑，金融条件维持宽松。",
            keySignals: [
              "综合宏观风险评分为 57（信号分化）。",
              "高收益债利差于 11 月 26 日报 3.12%。",
              "NFCI 近四周下行 0.04 至 -0.44。",
            ],
            risks: ["利率支柱形成阻力。", "宏观数据存在后续修订可能。"],
            watchNext: ["关注下一次信用利差收盘。", "关注下一期非农数据发布。"],
          },
        },
        "zh-TW": {
          brief: "平穩的信用利差部分對沖了利率謹慎訊號，綜合風險評分為 57。",
          detailed: {
            headline: "信用利差維持平穩但整體訊號依然分化",
            overview: "信用環境提供支撐，金融條件維持寬鬆。",
            keySignals: [
              "綜合宏觀風險評分為 57（訊號分化）。",
              "高收益債利差於 11 月 26 日報 3.12%。",
              "NFCI 近四週下行 0.04 至 -0.44。",
            ],
            risks: ["利率支柱形成阻力。", "宏觀資料存在後續修訂可能。"],
            watchNext: ["關注下一次信用利差收盤。", "關注下一期非農資料發布。"],
          },
        },
      },
    };

    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: JSON.stringify(modelOutput) }] } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const insight = await generateMarketInsightWithGemini({
      apiKey: "test-secret-key",
      model: "gemini-2.5-flash",
      context: baseContext,
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [requestUrl, requestInit] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(requestUrl).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
    );
    expect((requestInit.headers as Record<string, string>)["x-goog-api-key"]).toBe("test-secret-key");
    const requestBody = JSON.parse(String(requestInit.body));
    expect(requestBody.contents[0].parts[0].text).toContain('"weightPct":15');
    expect(insight.reportDate).toBe("2026-11-28");
    expect(insight.model).toBe("gemini-2.5-flash");
    expect(insight.translations?.["zh-CN"]?.brief).toContain("57");
    expect(insight.translations?.["zh-TW"]?.detailed.headline).toContain("分化");
  });

  it("throws generation-failed without leaking API key on HTTP errors", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ error: { message: "API key not valid" } }), { status: 403 }),
    );

    await expect(
      generateMarketInsightWithGemini({
        apiKey: "super-secret-value",
        context: baseContext,
        fetchImpl: fetchMock as unknown as typeof fetch,
      }),
    ).rejects.toMatchObject({
      code: "generation-failed",
      message: expect.not.stringContaining("super-secret-value"),
    });
  });
});
