import assert from "node:assert/strict";
import { test } from "node:test";
import { licenseKeysFromSeed, signLicense, verifyLicense, type LicensePayload } from "./ipam-license";

const payload: LicensePayload = { v: 1, lid: "6f1c2f0e-7f0a-4b7e-9a51-0d7b3c1e2a10", uid: "0b9c7c52-5d0f-4d3a-8f65-2f4f0c8d9e11", exp: "2030-01-01T00:00:00.000Z", iat: "2026-12-05T00:00:00.000Z" };
const before = new Date("2029-12-31T23:59:59.000Z");

test("a signed license verifies with the matching public key and returns its account and end date", async () => {
  const keys = await licenseKeysFromSeed("seed-one");
  const result = await verifyLicense(await signLicense(keys.privateKey, payload), keys.publicKey, before);
  assert.deepEqual(result, { ok: true, payload });
});
test("a license edited after signing is rejected", async () => {
  const keys = await licenseKeysFromSeed("seed-one");
  const key = await signLicense(keys.privateKey, payload);
  const forgedBody = Buffer.from(JSON.stringify({ ...payload, exp: null })).toString("base64url");
  const [prefix, , sig] = key.split(".");
  assert.deepEqual(await verifyLicense(`${prefix}.${forgedBody}.${sig}`, keys.publicKey, before), { ok: false, reason: "signature" });
});
test("a license signed by a different key is rejected", async () => {
  const other = await licenseKeysFromSeed("seed-two");
  const keys = await licenseKeysFromSeed("seed-one");
  assert.deepEqual(await verifyLicense(await signLicense(other.privateKey, payload), keys.publicKey, before), { ok: false, reason: "signature" });
});
test("a license past its end date is rejected, and one without an end date is not", async () => {
  const keys = await licenseKeysFromSeed("seed-one");
  const key = await signLicense(keys.privateKey, payload);
  assert.deepEqual(await verifyLicense(key, keys.publicKey, new Date("2030-01-01T00:00:00.000Z")), { ok: false, reason: "expired" });
  const open = await signLicense(keys.privateKey, { ...payload, exp: null });
  assert.equal((await verifyLicense(open, keys.publicKey, new Date("2099-01-01T00:00:00.000Z"))).ok, true);
});
test("text that is not a license key is rejected", async () => {
  const keys = await licenseKeysFromSeed("seed-one");
  for (const text of ["", "hello", "PSIPAM1.abc", "OTHER.abc.def", "PSIPAM1.@@.@@"]) assert.equal((await verifyLicense(text, keys.publicKey)).ok, false);
});
