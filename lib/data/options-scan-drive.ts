import { OPTIONS_SCAN_MAX_BYTES } from "../options-scan";

const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.readonly";
const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const DRIVE_ENDPOINT = "https://www.googleapis.com/drive/v3/files";
const REQUEST_TIMEOUT_MS = 15_000;

export type OptionsScanDriveEnv = {
  OPTIONS_SCAN_DRIVE_FILE_ID?: string;
  OPTIONS_SCAN_DRIVE_SERVICE_ACCOUNT_JSON?: string;
};

type ServiceAccount = { client_email?: unknown; private_key?: unknown; token_uri?: unknown };

export class OptionsScanDriveError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OptionsScanDriveError";
  }
}

function base64Url(value: string | Uint8Array) {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value;
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function pemToDer(pem: string) {
  const match = /^-----BEGIN PRIVATE KEY-----([\s\S]+)-----END PRIVATE KEY-----$/.exec(pem.trim());
  if (!match) throw new OptionsScanDriveError("Google Drive service-account key must be a PKCS#8 private key.");
  const encoded = match[1].replaceAll(/\s/g, "");
  try {
    const binary = atob(encoded);
    return Uint8Array.from(binary, (character) => character.charCodeAt(0));
  } catch {
    throw new OptionsScanDriveError("Google Drive service-account key is not valid base64.");
  }
}

function parseServiceAccount(value: string) {
  let parsed: ServiceAccount;
  try {
    parsed = JSON.parse(value) as ServiceAccount;
  } catch {
    throw new OptionsScanDriveError("Google Drive service-account configuration is not valid JSON.");
  }
  if (!parsed || typeof parsed.client_email !== "string" || !parsed.client_email.includes("@")) {
    throw new OptionsScanDriveError("Google Drive service-account configuration is missing client_email.");
  }
  if (typeof parsed.private_key !== "string") {
    throw new OptionsScanDriveError("Google Drive service-account configuration is missing private_key.");
  }
  const tokenUri = parsed.token_uri === undefined ? TOKEN_ENDPOINT : parsed.token_uri;
  if (typeof tokenUri !== "string" || tokenUri !== TOKEN_ENDPOINT) {
    throw new OptionsScanDriveError("Google Drive token endpoint must be https://oauth2.googleapis.com/token.");
  }
  return { clientEmail: parsed.client_email, privateKey: parsed.private_key, tokenUri };
}

function requestSignal() {
  if (typeof AbortSignal.timeout === "function") return AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const controller = new AbortController();
  setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  return controller.signal;
}

async function getAccessToken(account: ReturnType<typeof parseServiceAccount>, fetcher: typeof fetch) {
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }))}.${base64Url(JSON.stringify({
    iss: account.clientEmail,
    scope: DRIVE_SCOPE,
    aud: account.tokenUri,
    iat: now,
    exp: now + 3_600,
  }))}`;
  let key: CryptoKey;
  try {
    key = await crypto.subtle.importKey("pkcs8", pemToDer(account.privateKey), {
      name: "RSASSA-PKCS1-v1_5", hash: "SHA-256",
    }, false, ["sign"]);
  } catch {
    throw new OptionsScanDriveError("Google Drive service-account private key could not be imported.");
  }
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));
  const assertion = `${unsigned}.${base64Url(new Uint8Array(signature))}`;
  let response: Response;
  try {
    response = await fetcher(account.tokenUri, {
      method: "POST",
      // Workers supports manual redirects. The status check below rejects 3xx.
      redirect: "manual",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
      signal: requestSignal(),
    });
  } catch {
    throw new OptionsScanDriveError("Google Drive authentication request failed or timed out.");
  }
  if (!response.ok) throw new OptionsScanDriveError(`Google Drive authentication failed (HTTP ${response.status}).`);
  let body: unknown;
  try { body = await response.json(); } catch { throw new OptionsScanDriveError("Google Drive authentication returned invalid JSON."); }
  const token = (body as { access_token?: unknown })?.access_token;
  if (typeof token !== "string" || token.length === 0) throw new OptionsScanDriveError("Google Drive authentication returned no access token.");
  return token;
}

async function readLimited(response: Response) {
  const length = response.headers.get("content-length");
  if (length && Number.isFinite(Number(length)) && Number(length) > OPTIONS_SCAN_MAX_BYTES) {
    throw new OptionsScanDriveError(`Google Drive report exceeds the ${OPTIONS_SCAN_MAX_BYTES} byte limit.`);
  }
  if (!response.body) {
    const text = await response.text();
    if (new TextEncoder().encode(text).byteLength > OPTIONS_SCAN_MAX_BYTES) throw new OptionsScanDriveError(`Google Drive report exceeds the ${OPTIONS_SCAN_MAX_BYTES} byte limit.`);
    return text;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      total += next.value.byteLength;
      if (total > OPTIONS_SCAN_MAX_BYTES) {
        await reader.cancel();
        throw new OptionsScanDriveError(`Google Drive report exceeds the ${OPTIONS_SCAN_MAX_BYTES} byte limit.`);
      }
      chunks.push(next.value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
  catch { throw new OptionsScanDriveError("Google Drive report is not valid UTF-8."); }
}

export async function downloadOptionsScanFromDrive(
  env: OptionsScanDriveEnv,
  fetcher: typeof fetch = fetch,
): Promise<unknown> {
  const fileId = env.OPTIONS_SCAN_DRIVE_FILE_ID?.trim();
  const serviceJson = env.OPTIONS_SCAN_DRIVE_SERVICE_ACCOUNT_JSON?.trim();
  if (!fileId && !serviceJson) return null;
  if (!fileId || !serviceJson) throw new OptionsScanDriveError("Google Drive import requires both file ID and service-account JSON.");
  if (!/^[A-Za-z0-9_-]{1,512}$/.test(fileId)) throw new OptionsScanDriveError("Google Drive file ID is invalid.");
  const account = parseServiceAccount(serviceJson);
  const token = await getAccessToken(account, fetcher);
  const url = `${DRIVE_ENDPOINT}/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`;
  let response: Response;
  try {
    response = await fetcher(url, { redirect: "manual", headers: { authorization: `Bearer ${token}` }, signal: requestSignal() });
  } catch { throw new OptionsScanDriveError("Google Drive report request failed or timed out."); }
  if (!response.ok) throw new OptionsScanDriveError(`Google Drive report download failed (HTTP ${response.status}).`);
  const text = await readLimited(response);
  try { return JSON.parse(text); } catch { throw new OptionsScanDriveError("Google Drive report is not valid JSON."); }
}
