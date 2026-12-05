import { licenseKeysFromSeed } from "./ipam-license";

export async function loadLicenseKeys() {
  const seed = process.env["IPAM_LICENSE_SIGNING_SEED"];
  if (!seed) throw new Error("License signing is not configured.");
  return licenseKeysFromSeed(seed);
}
