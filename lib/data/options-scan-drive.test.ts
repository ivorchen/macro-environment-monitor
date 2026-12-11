import { webcrypto } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { OPTIONS_SCAN_DRIVE_FOLDER_ID, OPTIONS_SCAN_MAX_BYTES } from "../options-scan";
import { downloadOptionsScanFromDrive, OptionsScanDriveError } from "./options-scan-drive";

const cryptoApi = globalThis.crypto ?? webcrypto;
let serviceAccountJson = "";

function pem(bytes: ArrayBuffer) {
  let binary = "";
  for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
  const encoded = btoa(binary);
  return `-----BEGIN PRIVATE KEY-----\n${encoded.match(/.{1,64}/g)?.join("\n")}\n-----END PRIVATE KEY-----`;
}

beforeAll(async () => {
  const pair = await cryptoApi.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  serviceAccountJson = JSON.stringify({ client_email: "options-scan-test@example.iam.gserviceaccount.com", private_key: pem(await cryptoApi.subtle.exportKey("pkcs8", pair.privateKey)) });
});

function env() {
  return { OPTIONS_SCAN_DRIVE_SERVICE_ACCOUNT_JSON: serviceAccountJson };
}

const olderScan = { id: "older-file", name: "options-scan-2026-12-10T13-30-00.000Z.json", mimeType: "application/json" };
const latestScan = { id: "test-file", name: "options-scan-2026-12-11T13-30-00.000Z.json", mimeType: "application/json" };
const unmatchedFile = { id: "unmatched", name: "notes.json", mimeType: "application/json" };
const googleDoc = { id: "google-doc", name: "options-scan-notes.json", mimeType: "application/vnd.google-apps.document" };

function fetcherFor(body: string, status = 200, pages = [{ files: [latestScan] }]) {
  return async (input: RequestInfo | URL, init?: RequestInit) => {
    expect(init?.redirect).toBe("manual");
    const url = new URL(String(input));
    if (url.href === "https://oauth2.googleapis.com/token") {
      expect(init?.method).toBe("POST");
      return Response.json({ access_token: "test-token" });
    }
    expect(url.origin).toBe("https://www.googleapis.com");
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer test-token");
    if (url.pathname === "/drive/v3/files") {
      expect(url.searchParams.get("q")).toBe(`'${OPTIONS_SCAN_DRIVE_FOLDER_ID}' in parents and trashed = false and name contains 'options-scan'`);
      expect(url.searchParams.get("orderBy")).toBe("createdTime desc,name desc");
      const pageIndex = Number(url.searchParams.get("pageToken") || "0");
      const nextPageToken = pageIndex + 1 < pages.length ? String(pageIndex + 1) : undefined;
      return Response.json({ ...pages[pageIndex], nextPageToken });
    }
    expect(url.pathname).toBe("/drive/v3/files/test-file");
    expect(url.searchParams.get("alt")).toBe("media");
    return new Response(body, { status });
  };
}

describe("downloadOptionsScanFromDrive", () => {
  it("returns null when Drive import is not configured", async () => {
    await expect(downloadOptionsScanFromDrive({}, fetcherFor("{}"))).resolves.toBeNull();
  });

  it("downloads the newest matching JSON after skipping other files and empty pages", async () => {
    const report = { version: 1, calls: [{ ticker: "AAPL" }], puts: [] };
    const pages = [
      { files: [] },
      { files: [unmatchedFile, googleDoc] },
      { files: [latestScan, olderScan] },
    ];
    await expect(downloadOptionsScanFromDrive(env(), fetcherFor(JSON.stringify(report), 200, pages))).resolves.toEqual(report);
  });

  it("returns null when the folder has no matching files", async () => {
    await expect(downloadOptionsScanFromDrive(env(), fetcherFor("{}", 200, [{ files: [unmatchedFile] }]))).resolves.toBeNull();
  });

  it("reports a folder permission failure without downloading a file", async () => {
    const fetcher = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      if (url.hostname === "oauth2.googleapis.com") return fetcherFor("{}")(input, init);
      expect(url.pathname).toBe("/drive/v3/files");
      return new Response("private error", { status: 403 });
    };
    await expect(downloadOptionsScanFromDrive(env(), fetcher)).rejects.toThrow("folder listing failed (HTTP 403)");
  });

  it("rejects malformed service-account JSON", async () => {
    await expect(downloadOptionsScanFromDrive({ OPTIONS_SCAN_DRIVE_SERVICE_ACCOUNT_JSON: "not-json" }, fetcherFor("{}"))).rejects.toBeInstanceOf(OptionsScanDriveError);
  });

  it("rejects oversized reports before parsing, including without Content-Length", async () => {
    const oversized = "{" + "x".repeat(OPTIONS_SCAN_MAX_BYTES + 1) + "}";
    await expect(downloadOptionsScanFromDrive(env(), fetcherFor(oversized))).rejects.toThrow("exceeds");
  });

  it("rejects OAuth redirects without sending the assertion to another host", async () => {
    const redirect = async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(String(input)).toBe("https://oauth2.googleapis.com/token");
      expect(init?.redirect).toBe("manual");
      return Response.redirect("https://example.com/token", 307);
    };
    await expect(downloadOptionsScanFromDrive(env(), redirect)).rejects.toThrow("HTTP 307");
  });

  it("rejects Drive HTTP errors without exposing response content", async () => {
    await expect(downloadOptionsScanFromDrive(env(), fetcherFor("private secret", 404))).rejects.toThrow("HTTP 404");
  });
});
