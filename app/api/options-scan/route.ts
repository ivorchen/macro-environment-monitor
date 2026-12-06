import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

import { createOptionsScanStore, OPTIONS_SCAN_RETENTION_SECONDS } from "../../../lib/data/options-scan-store";
import { getWorkerStorage } from "../../../lib/data/platform-storage";
import {
  isOptionsScanStale,
  OPTIONS_SCAN_MAX_BYTES,
  OptionsScanValidationError,
  parseOptionsScanReport,
  type OptionsScanFeed,
  type OptionsScanReport,
} from "../../../lib/options-scan";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store" };

function reply<T>(body: T, status = 200) {
  return NextResponse.json(body, { status, headers });
}

async function readPublishedReport(store: ReturnType<typeof createOptionsScanStore>) {
  const record = await store?.get();
  if (!record) return null;
  try {
    return parseOptionsScanReport(record);
  } catch {
    return null;
  }
}

function hasPublishToken(request: Request, token: string) {
  const encoder = new TextEncoder();
  const expected = encoder.encode(`Bearer ${token}`);
  const supplied = encoder.encode(request.headers.get("authorization") ?? "");
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

async function readBody(request: Request): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError("Missing JSON body");

  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let body = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > OPTIONS_SCAN_MAX_BYTES) {
        await reader.cancel();
        throw new RangeError("Report exceeds the size limit");
      }
      body += decoder.decode(value, { stream: true });
    }
    return JSON.parse(body + decoder.decode());
  } finally {
    reader.releaseLock();
  }
}

export async function GET() {
  const store = createOptionsScanStore();
  const worker = getWorkerStorage();
  const driveConfigured = Boolean(worker?.OPTIONS_SCAN_DRIVE_FILE_ID?.trim()
    && worker.OPTIONS_SCAN_DRIVE_SERVICE_ACCOUNT_JSON?.trim());
  let publicationAvailable = Boolean(store && (driveConfigured || process.env.OPTIONS_SCAN_PUBLISH_TOKEN?.trim()));
  const published = await readPublishedReport(store).catch(() => {
    publicationAvailable = false;
    return null;
  });
  return reply<OptionsScanFeed>({
    report: published,
    source: published ? "published" : "unavailable",
    stale: published ? isOptionsScanStale(published, new Date()) : false,
    publicationAvailable,
  });
}

export async function POST(request: Request) {
  const token = process.env.OPTIONS_SCAN_PUBLISH_TOKEN?.trim();
  if (!token) return reply({ error: "Options report publishing is disabled." }, 503);
  if (!hasPublishToken(request, token)) return reply({ error: "A valid publisher token is required." }, 401);
  const mediaType = request.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  if (mediaType !== "application/json") {
    return reply({ error: "Use application/json for the report." }, 415);
  }

  const store = createOptionsScanStore();
  if (!store) return reply({ error: "Options report storage is unavailable." }, 503);

  let report: OptionsScanReport;
  try {
    report = parseOptionsScanReport(await readBody(request));
  } catch (error) {
    if (error instanceof RangeError) return reply({ error: "The options report is too large." }, 413);
    const message = error instanceof OptionsScanValidationError ? error.message : "Send a valid JSON report.";
    return reply({ error: message }, 400);
  }

  const { generatedAt } = report;
  const age = generatedAt ? Date.now() - Date.parse(generatedAt) : Infinity;
  if (!generatedAt || age < -5 * 60_000 || age >= OPTIONS_SCAN_RETENTION_SECONDS * 1_000) {
    return reply({ error: "The report timestamp is outside the publication window." }, 422);
  }

  try {
    const result = await store.publish({ ...report, generatedAt });
    if (result === "conflict") {
      return reply({ error: "An equally recent or newer options report is already published." }, 409);
    }
    return reply({ published: true, generatedAt }, result === "created" ? 201 : 200);
  } catch {
    return reply({ error: "Publication could not be confirmed. Retry the same report." }, 503);
  }
}
