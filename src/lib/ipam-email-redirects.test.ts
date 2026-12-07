import assert from "node:assert/strict";
import { test } from "node:test";
import { ipamEmailRedirect } from "./ipam-email-redirects";

test("IPAM password reset emails return to the existing pulse-speed.com site", () => {
  assert.equal(ipamEmailRedirect("/reset-password"), "https://pulse-speed.com/reset-password");
});

test("IPAM account confirmation emails return to the existing pulse-speed.com site", () => {
  assert.equal(ipamEmailRedirect("/ipam"), "https://pulse-speed.com/ipam");
});