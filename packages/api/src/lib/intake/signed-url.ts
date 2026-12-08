import { SIGNED_URL_TTL_SECONDS } from "./constants";

const TRAILING_SLASH = /\/$/u;

export type IntakeSignedMethod = "PUT" | "GET";

export interface IntakeSignedPayload {
  assetId: string;
  contentType: string;
  exp: number;
  method: IntakeSignedMethod;
  objectKey: string;
  sizeBytes: number;
}

function toBase64Url(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = "";

  for (const byte of view) {
    binary += String.fromCodePoint(byte);
  }

  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll(/[=]+$/gu, "");
}

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const padded = value
    .replaceAll("-", "+")
    .replaceAll("_", "/")
    .padEnd(Math.ceil(value.length / 4) * 4, "=");

  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);

  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.codePointAt(i) ?? 0;
  }

  return bytes;
}

function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { hash: "SHA-256", name: "HMAC" },
    false,
    ["sign", "verify"]
  );
}

async function sign(secret: string, message: string): Promise<string> {
  const key = await hmacKey(secret);

  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(message)
  );

  return toBase64Url(signature);
}

async function verify(
  secret: string,
  message: string,
  signature: string
): Promise<boolean> {
  const key = await hmacKey(secret);
  const signatureBytes = fromBase64Url(signature);

  return crypto.subtle.verify(
    "HMAC",
    key,
    signatureBytes,
    new TextEncoder().encode(message)
  );
}

function encodePayload(payload: IntakeSignedPayload): string {
  return toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
}

function decodePayload(encoded: string): IntakeSignedPayload | null {
  try {
    const json = new TextDecoder().decode(fromBase64Url(encoded));
    const parsed: unknown = JSON.parse(json);

    if (
      typeof parsed !== "object" ||
      parsed === null ||
      !("assetId" in parsed) ||
      !("contentType" in parsed) ||
      !("exp" in parsed) ||
      !("method" in parsed) ||
      !("objectKey" in parsed) ||
      !("sizeBytes" in parsed)
    ) {
      return null;
    }

    const candidate = parsed as IntakeSignedPayload;

    if (
      typeof candidate.assetId !== "string" ||
      typeof candidate.contentType !== "string" ||
      typeof candidate.exp !== "number" ||
      (candidate.method !== "PUT" && candidate.method !== "GET") ||
      typeof candidate.objectKey !== "string" ||
      typeof candidate.sizeBytes !== "number"
    ) {
      return null;
    }

    return candidate;
  } catch {
    return null;
  }
}

export async function mintIntakeSignedToken(
  secret: string,
  payload: Omit<IntakeSignedPayload, "exp">,
  ttlSeconds = SIGNED_URL_TTL_SECONDS
): Promise<{ expiresAt: number; token: string }> {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const full: IntakeSignedPayload = { ...payload, exp };
  const body = encodePayload(full);
  const signature = await sign(secret, body);

  return {
    expiresAt: exp * 1000,
    token: `${body}.${signature}`,
  };
}

export async function verifyIntakeSignedToken(
  secret: string,
  token: string
): Promise<IntakeSignedPayload | null> {
  const [body, signature] = token.split(".");

  if (!(body && signature)) {
    return null;
  }

  const valid = await verify(secret, body, signature);

  if (!valid) {
    return null;
  }

  const payload = decodePayload(body);

  if (!payload) {
    return null;
  }

  if (payload.exp < Math.floor(Date.now() / 1000)) {
    return null;
  }

  return payload;
}

export function buildIntakeSignedUrl(
  serverBaseUrl: string,
  token: string
): string {
  const base = serverBaseUrl.replace(TRAILING_SLASH, "");

  return `${base}/intake/r2/${encodeURIComponent(token)}`;
}
