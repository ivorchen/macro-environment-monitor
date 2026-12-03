import { DEFAULT_GEMINI_MODEL } from "./gemini-insight";
import { reportDateInNewYork } from "./market-insight";
import {
  MarketNewsError,
  validateMarketNewsFeed,
  type MarketNewsFeed,
  type MarketNewsItem,
} from "./market-news";

const CATEGORY_ORDER = new Map<string, number>([
  ["AI", 0],
  ["Tech", 1],
  ["Semiconductors", 2],
  ["US Markets", 3],
  ["Macro", 4],
  ["Global", 5],
]);

const RSS_NEWS_FEEDS = [
  { source: "CNBC", url: "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=20910258" },
  { source: "CNBC", url: "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=19854910" },
  { source: "TechCrunch", url: "https://techcrunch.com/category/artificial-intelligence/feed/" },
  { source: "MarketWatch", url: "https://feeds.content.dowjones.io/public/rss/mw_topstories" },
  { source: "Federal Reserve", url: "https://www.federalreserve.gov/feeds/press_all.xml" },
] as const;

type RssCandidate = {
  source: string;
  title: string;
  description: string;
  url: string;
  publishedAt: string;
};

function decodeXmlEntities(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)))
    .replace(/\s+/g, " ")
    .trim();
}

function extractXmlTag(block: string, tag: string): string {
  const match = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return match ? decodeXmlEntities(match[1]) : "";
}

function parseRssItems(xml: string, defaultSource: string, now: Date): RssCandidate[] {
  const cutoffMs = now.getTime() - 7 * 24 * 60 * 60 * 1000;
  const items: RssCandidate[] = [];
  const matches = xml.matchAll(/<item[\s>]([\s\S]*?)<\/item>/gi);
  for (const match of matches) {
    const block = match[1];
    const title = extractXmlTag(block, "title");
    const link = extractXmlTag(block, "link");
    const pubRaw = extractXmlTag(block, "pubDate");
    const description = extractXmlTag(block, "description").slice(0, 260);
    if (!title || !isValidHttpsUrl(link) || !pubRaw) continue;
    const parsedTime = Date.parse(pubRaw);
    if (Number.isNaN(parsedTime) || parsedTime > now.getTime() || parsedTime < cutoffMs) continue;
    items.push({
      source: defaultSource,
      title,
      description,
      url: link.trim(),
      publishedAt: new Date(parsedTime).toISOString(),
    });
  }
  return items;
}

async function fetchRssCandidates(fetchFn: typeof fetch, now: Date): Promise<RssCandidate[]> {
  const settled = await Promise.allSettled(
    RSS_NEWS_FEEDS.map(async (feed) => {
      const response = await fetchFn(feed.url, {
        headers: { "User-Agent": "MacroEnvironmentMonitor/1.0" },
        signal: AbortSignal.timeout(8_000),
      });
      if (!response.ok) return [] as RssCandidate[];
      return parseRssItems(await response.text(), feed.source, now).slice(0, 6);
    }),
  );

  const seenUrls = new Set<string>();
  const candidates: RssCandidate[] = [];
  for (const result of settled) {
    if (result.status !== "fulfilled") continue;
    for (const item of result.value) {
      if (seenUrls.has(item.url)) continue;
      seenUrls.add(item.url);
      candidates.push(item);
    }
  }

  candidates.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  return candidates.slice(0, 24);
}

type RawNewsCandidate = {
  id?: unknown;
  headline?: unknown;
  summary?: unknown;
  source?: unknown;
  publishedAt?: unknown;
  url?: unknown;
  category?: unknown;
  translations?: unknown;
};

function stripMarkdownFences(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}

function extractJsonPayload(raw: string): unknown {
  const cleaned = stripMarkdownFences(raw);
  try {
    return JSON.parse(cleaned);
  } catch {
    const objStart = cleaned.indexOf("{");
    const objEnd = cleaned.lastIndexOf("}");
    if (objStart !== -1 && objEnd > objStart) {
      try {
        return JSON.parse(cleaned.slice(objStart, objEnd + 1));
      } catch {
        // Fall through to array extraction.
      }
    }
    const arrStart = cleaned.indexOf("[");
    const arrEnd = cleaned.lastIndexOf("]");
    if (arrStart !== -1 && arrEnd > arrStart) {
      return JSON.parse(cleaned.slice(arrStart, arrEnd + 1));
    }
    throw new Error("No JSON object or array found.");
  }
}

function nonEmptyText(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function normalizeCategory(raw: unknown): string {
  const text = nonEmptyText(raw);
  if (!text) return "Global";
  const lower = text.toLowerCase();
  if (lower.includes("semi") || lower.includes("chip")) return "Semiconductors";
  if (lower === "ai" || lower.includes("artificial intelligence") || lower.includes("ai ")) return "AI";
  if (lower.includes("tech") || lower.includes("cloud") || lower.includes("software")) return "Tech";
  if (lower.includes("us ") || lower.includes("u.s.") || lower.includes("equit") || lower.includes("wall street") || lower.includes("stock")) return "US Markets";
  if (lower.includes("macro") || lower.includes("fed") || lower.includes("rates") || lower.includes("economy") || lower.includes("inflation")) return "Macro";
  if (lower.includes("global") || lower.includes("world") || lower.includes("europe") || lower.includes("asia")) return "Global";
  return text;
}

function normalizePublishedAt(raw: unknown, now: Date): string | null {
  const text = nonEmptyText(raw);
  if (!text || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/i.test(text)) return null;
  const parsed = Date.parse(text);
  if (Number.isNaN(parsed)) return null;
  if (parsed > now.getTime()) return null;
  return new Date(parsed).toISOString();
}

function isValidHttpsUrl(raw: unknown): raw is string {
  const text = nonEmptyText(raw);
  if (!text) return false;
  try {
    return new URL(text).protocol === "https:";
  } catch {
    return false;
  }
}

function slugId(headline: string, index: number): string {
  const slug = headline
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return slug ? `${slug}-${index + 1}` : `news-${index + 1}`;
}

function normalizeTranslation(
  rawTranslations: unknown,
  locale: "zh-CN" | "zh-TW",
  fallback: { headline: string; summary: string; category: string },
) {
  const record =
    rawTranslations && typeof rawTranslations === "object"
      ? (rawTranslations as Record<string, unknown>)[locale]
      : undefined;
  const localized =
    record && typeof record === "object" ? (record as Record<string, unknown>) : {};
  return {
    headline: nonEmptyText(localized.headline) ?? fallback.headline,
    summary: nonEmptyText(localized.summary) ?? fallback.summary,
    category: nonEmptyText(localized.category) ?? fallback.category,
  };
}

export async function generateMarketNewsWithGemini(options: {
  apiKey: string;
  model?: string;
  now?: Date;
  fetchImpl?: typeof fetch;
}): Promise<MarketNewsFeed> {
  const now = options.now ?? new Date();
  const model = options.model?.trim() || DEFAULT_GEMINI_MODEL;
  const fetchFn = options.fetchImpl ?? fetch;
  const nyDate = reportDateInNewYork(now);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const prompt = [
    "You are an institutional market news editor for Macro Environment Monitor.",
    `Current UTC time: ${now.toISOString()} (New York date: ${nyDate}).`,
    "Use Google Search to gather the 8 most significant, verified U.S. and global market news stories from the past 24 to 72 hours.",
    "",
    "Priority topics:",
    "1. Artificial Intelligence (AI): frontier models, hyperscaler AI capex, AI infrastructure, enterprise adoption, and AI financing.",
    "2. Tech & Semiconductors: Big Tech earnings/guidance, chips, data centers, cloud, and antitrust/export rules.",
    "3. U.S. Markets & Macro: S&P 500 / Nasdaq moves, Treasury yields, Fed policy expectations, inflation, growth, and major global market developments (Europe/Asia/central banks).",
    "",
    "Strict requirements:",
    "- Report only real, search-verified stories with accurate publisher names and working `https://` URLs from your search results. Never fabricate headlines, dates, or URLs.",
    "- Keep tone factual and concise; never offer trading advice or price targets.",
    "- Sort items from newest (`publishedAt` descending) to oldest.",
    '- Use exact category values from: `"AI"`, `"Tech"`, `"Semiconductors"`, `"US Markets"`, `"Macro"`, `"Global"`.',
    "- Respond ONLY with valid JSON matching this exact structure (no prose outside JSON):",
    '{',
    '  "items": [',
    '    {',
    '      "id": "kebab-case-slug",',
    '      "headline": "Concise 6-14 word English headline",',
    '      "summary": "1-2 crisp sentences explaining the development and market/sector relevance.",',
    '      "source": "Publisher Name",',
    '      "publishedAt": "2026-11-28T15:30:00Z",',
    '      "url": "https://...",',
    '      "category": "AI",',
    '      "translations": {',
    '        "zh-CN": { "headline": "...", "summary": "...", "category": "..." },',
    '        "zh-TW": { "headline": "...", "summary": "...", "category": "..." }',
    '      }',
    '    }',
    '  ]',
    '}',
  ].join("\n");

  let response: Response;
  try {
    response = await fetchFn(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": options.apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        tools: [{ google_search: {} }],
        generationConfig: {
          temperature: 0.2,
        },
      }),
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    throw new MarketNewsError(
      "Could not reach the Gemini API to generate market news.",
      "generation-failed",
    );
  }

  let usedRssFallback = false;
  let rssByUrl: Map<string, RssCandidate> | null = null;

  if (!response.ok) {
    let reason = `HTTP ${response.status}`;
    try {
      const errBody = (await response.json()) as { error?: { message?: string } };
      if (errBody.error?.message) {
        reason = errBody.error.message.slice(0, 180);
      }
    } catch {
      // Ignore unparseable error payloads.
    }

    const isSearchQuotaError =
      response.status === 429 || /quota|rate.?limit/i.test(reason);
    if (!isSearchQuotaError) {
      throw new MarketNewsError(
        `Gemini market-news request failed (${reason}).`,
        "generation-failed",
      );
    }

    const candidates = await fetchRssCandidates(fetchFn, now);
    if (candidates.length < 2) {
      throw new MarketNewsError(
        `Gemini market-news request failed (${reason}).`,
        "generation-failed",
      );
    }

    usedRssFallback = true;
    rssByUrl = new Map(candidates.map((item) => [item.url, item]));
    const rssPrompt = [
      "You are an institutional market news editor for Macro Environment Monitor.",
      `Current UTC time: ${now.toISOString()} (New York date: ${nyDate}).`,
      "Select the 8 most significant U.S. and global market news stories from ONLY the verified RSS candidates below.",
      "",
      "Priority topics: 1) AI & AI infrastructure, 2) Tech & Semiconductors, 3) U.S. Markets, Fed policy & Macro.",
      "",
      "Strict requirements:",
      "- Use ONLY stories from the candidate list below. Copy each story's exact `url`, `source`, and `publishedAt` verbatim.",
      "- Keep tone factual and concise; never offer trading advice or price targets.",
      "- Sort items from newest (`publishedAt` descending) to oldest.",
      '- Use exact category values from: `"AI"`, `"Tech"`, `"Semiconductors"`, `"US Markets"`, `"Macro"`, `"Global"`.',
      "- Respond ONLY with valid JSON matching this exact structure:",
      '{ "items": [ { "id": "kebab-case-slug", "headline": "6-14 word English headline", "summary": "1-2 crisp factual sentences.", "source": "Exact source", "publishedAt": "Exact ISO timestamp", "url": "Exact https URL", "category": "AI", "translations": { "zh-CN": { "headline": "...", "summary": "...", "category": "..." }, "zh-TW": { "headline": "...", "summary": "...", "category": "..." } } } ] }',
      "",
      "Verified RSS candidates:",
      JSON.stringify(candidates),
    ].join("\n");

    try {
      response = await fetchFn(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": options.apiKey,
        },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: rssPrompt }] }],
          generationConfig: {
            temperature: 0.2,
            responseMimeType: "application/json",
          },
        }),
        signal: AbortSignal.timeout(45_000),
      });
    } catch {
      throw new MarketNewsError(
        "Could not reach the Gemini API to curate RSS market news.",
        "generation-failed",
      );
    }

    if (!response.ok) {
      let fallbackReason = `HTTP ${response.status}`;
      try {
        const errBody = (await response.json()) as { error?: { message?: string } };
        if (errBody.error?.message) {
          fallbackReason = errBody.error.message.slice(0, 180);
        }
      } catch {
        // Ignore unparseable error payloads.
      }
      throw new MarketNewsError(
        `Gemini market-news fallback failed (${fallbackReason}).`,
        "generation-failed",
      );
    }
  }

  let body: {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  try {
    body = (await response.json()) as typeof body;
  } catch {
    throw new MarketNewsError("Gemini API returned invalid JSON.", "generation-failed");
  }

  const candidate = body.candidates?.[0];
  const rawText = candidate?.content?.parts?.map((p) => p.text ?? "").join("\n").trim();
  if (!rawText) {
    throw new MarketNewsError("Gemini API returned empty market news.", "generation-failed");
  }

  let parsed: unknown;
  try {
    parsed = extractJsonPayload(rawText);
  } catch {
    throw new MarketNewsError("Gemini market-news output was not valid JSON.", "generation-failed");
  }

  const rawItems: RawNewsCandidate[] = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object" && Array.isArray((parsed as { items?: unknown }).items)
      ? ((parsed as { items: RawNewsCandidate[] }).items)
      : [];

  const seenUrls = new Set<string>();
  const seenHeadlines = new Set<string>();
  const normalizedItems: MarketNewsItem[] = [];

  for (let index = 0; index < rawItems.length; index += 1) {
    const raw = rawItems[index];
    if (!raw || typeof raw !== "object") continue;

    const headline = nonEmptyText(raw.headline);
    const summary = nonEmptyText(raw.summary);
    const source = nonEmptyText(raw.source);
    if (!headline || !summary || !source) continue;

    if (!isValidHttpsUrl(raw.url)) continue;
    const resolvedUrl = raw.url.trim();
    const verifiedRss = rssByUrl?.get(resolvedUrl);
    if (usedRssFallback && !verifiedRss) continue;
    const publishedAt = verifiedRss?.publishedAt ?? normalizePublishedAt(raw.publishedAt, now);
    if (!publishedAt) continue;
    const resolvedSource = verifiedRss?.source ?? source;

    const dedupeHeadline = headline.toLowerCase();
    if (seenUrls.has(resolvedUrl) || seenHeadlines.has(dedupeHeadline)) continue;
    seenUrls.add(resolvedUrl);
    seenHeadlines.add(dedupeHeadline);

    const category = normalizeCategory(raw.category);
    normalizedItems.push({
      id: nonEmptyText(raw.id) ?? slugId(headline, normalizedItems.length),
      source: resolvedSource,
      headline,
      summary,
      publishedAt,
      url: resolvedUrl,
      category,
      translations: {
        "zh-CN": normalizeTranslation(raw.translations, "zh-CN", { headline, summary, category }),
        "zh-TW": normalizeTranslation(raw.translations, "zh-TW", { headline, summary, category }),
      },
      originatingReports: [
        usedRssFallback
          ? { id: "gemini-rss", name: `Gemini RSS (${model})` }
          : { id: "gemini-search", name: `Gemini Search (${model})` },
      ],
    });
  }

  normalizedItems.sort((a, b) => {
    const timeDiff = Date.parse(b.publishedAt) - Date.parse(a.publishedAt);
    if (timeDiff !== 0) return timeDiff;
    const rankA = CATEGORY_ORDER.get(a.category) ?? 99;
    const rankB = CATEGORY_ORDER.get(b.category) ?? 99;
    return rankA - rankB;
  });

  if (normalizedItems.length < 2) {
    throw new MarketNewsError(
      "Gemini market-news response did not return enough grounded items.",
      "generation-failed",
    );
  }

  return validateMarketNewsFeed({
    generatedAt: now.toISOString(),
    model,
    items: normalizedItems.slice(0, 8),
  });
}
