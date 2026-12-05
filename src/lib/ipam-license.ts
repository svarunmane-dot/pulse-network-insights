import { z } from "zod";

// Browser-safe license format shared by the server and any future offline client.
// Key = PSIPAM1.<base64url JSON payload>.<base64url Ed25519 signature over "PSIPAM1.<payload>">
export const LICENSE_PREFIX = "PSIPAM1";
export const licensePayloadSchema = z.object({
  v: z.literal(1),
  lid: z.string().uuid(),
  uid: z.string().uuid(),
  exp: z.string().datetime().nullable(),
  iat: z.string().datetime(),
});
export type LicensePayload = z.infer<typeof licensePayloadSchema>;
export type LicenseCheck =
  | { ok: true; payload: LicensePayload }
  | { ok: false; reason: "malformed" | "signature" | "expired" };

const PKCS8_ED25519_PREFIX = [0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20];

function toBase64Url(bytes: Uint8Array) {
  let text = "";
  for (const byte of bytes) text += String.fromCharCode(byte);
  return btoa(text).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function fromBase64Url(text: string) {
  if (!/^[A-Za-z0-9_-]+$/.test(text)) return null;
  try {
    const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
    return out;
  } catch { return null; }
}

/** Derives the Ed25519 signing key and its public verification key from a private seed string. */
export async function licenseKeysFromSeed(seed: string) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(seed)));
  const pkcs8 = new Uint8Array(48);
  pkcs8.set(PKCS8_ED25519_PREFIX);
  pkcs8.set(digest, 16);
  const privateKey = await crypto.subtle.importKey("pkcs8", pkcs8, { name: "Ed25519" }, true, ["sign"]);
  const jwk = await crypto.subtle.exportKey("jwk", privateKey);
  if (!jwk.x) throw new Error("License signing key is unavailable.");
  return { privateKey, publicKey: jwk.x };
}

export async function signLicense(privateKey: CryptoKey, payload: LicensePayload) {
  const body = `${LICENSE_PREFIX}.${toBase64Url(new TextEncoder().encode(JSON.stringify(licensePayloadSchema.parse(payload))))}`;
  const signature = await crypto.subtle.sign({ name: "Ed25519" }, privateKey, new TextEncoder().encode(body));
  return `${body}.${toBase64Url(new Uint8Array(signature))}`;
}

/** Checks format, signature and end date. Works without a network connection. */
export async function verifyLicense(key: string, publicKey: string, now: Date = new Date()): Promise<LicenseCheck> {
  const parts = key.trim().split(".");
  const [prefix, body, sig] = parts;
  if (parts.length !== 3 || prefix !== LICENSE_PREFIX || !body || !sig) return { ok: false, reason: "malformed" };
  const payloadBytes = fromBase64Url(body);
  const signature = fromBase64Url(sig);
  const publicBytes = fromBase64Url(publicKey);
  if (!payloadBytes || !signature || !publicBytes || publicBytes.length !== 32) return { ok: false, reason: "malformed" };
  let valid = false;
  try {
    const verifier = await crypto.subtle.importKey("raw", publicBytes, { name: "Ed25519" }, false, ["verify"]);
    valid = await crypto.subtle.verify({ name: "Ed25519" }, verifier, signature, new TextEncoder().encode(`${prefix}.${body}`));
  } catch { valid = false; }
  if (!valid) return { ok: false, reason: "signature" };
  let json: unknown;
  try { json = JSON.parse(new TextDecoder().decode(payloadBytes)); } catch { return { ok: false, reason: "malformed" }; }
  const payload = licensePayloadSchema.safeParse(json);
  if (!payload.success) return { ok: false, reason: "malformed" };
  if (payload.data.exp !== null && Date.parse(payload.data.exp) <= now.getTime()) return { ok: false, reason: "expired" };
  return { ok: true, payload: payload.data };
}
