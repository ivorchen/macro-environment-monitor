import { webcrypto } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { OPTIONS_SCAN_MAX_BYTES } from "../options-scan";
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

function env(): { OPTIONS_SCAN_DRIVE_FILE_ID: string; OPTIONS_SCAN_DRIVE_SERVICE_ACCOUNT_JSON: string } {
  return { OPTIONS_SCAN_DRIVE_FILE_ID: "test-file", OPTIONS_SCAN_DRIVE_SERVICE_ACCOUNT_JSON: serviceAccountJson };
}

function fetcherFor(body: string, status = 200, headers?: HeadersInit) {
  return async (input: RequestInfo | URL, init?: RequestInit) => {
    expect(init?.redirect).toBe("manual");
    const url = String(input);
    if (url === "https://oauth2.googleapis.com/token") {
      expect(init?.method).toBe("POST");
      return new Response(JSON.stringify({ access_token: "test-token" }), { status: 200 });
    }
    expect(url).toContain("https://www.googleapis.com/drive/v3/files/test-file");
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer test-token");
    return new Response(body, { status, headers });
  };
}

describe("downloadOptionsScanFromDrive", () => {
  it("returns null when Drive import is not configured", async () => {
    await expect(downloadOptionsScanFromDrive({}, fetcherFor("{}"))).resolves.toBeNull();
  });

  it("downloads and parses a private Drive JSON report", async () => {
    const report = { version: 1, calls: [{ ticker: "AAPL" }], puts: [] };
    await expect(downloadOptionsScanFromDrive(env(), fetcherFor(JSON.stringify(report)))).resolves.toEqual(report);
  });

  it("rejects partial configuration and malformed service-account JSON", async () => {
    await expect(downloadOptionsScanFromDrive({ OPTIONS_SCAN_DRIVE_FILE_ID: "test-file" }, fetcherFor("{}"))).rejects.toThrow("requires both");
    await expect(downloadOptionsScanFromDrive({ ...env(), OPTIONS_SCAN_DRIVE_SERVICE_ACCOUNT_JSON: "not-json" }, fetcherFor("{}"))).rejects.toBeInstanceOf(OptionsScanDriveError);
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
