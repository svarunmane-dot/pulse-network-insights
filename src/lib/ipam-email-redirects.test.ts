import assert from "node:assert/strict";
import { test } from "node:test";
import { ipamEmailRedirect, recoveryLinkForward } from "./ipam-email-redirects";

test("IPAM password reset emails return to the existing pulse-speed.com site", () => {
  assert.equal(ipamEmailRedirect("/reset-password"), "https://pulse-speed.com/reset-password");
});

test("IPAM account confirmation emails return to the existing pulse-speed.com site", () => {
  assert.equal(ipamEmailRedirect("/ipam"), "https://pulse-speed.com/ipam");
});

test("a recovery link that lands on the Lovable-hosted address continues to the pulse-speed.com reset page", () => {
  assert.equal(
    recoveryLinkForward("https://21b9ac0a-44d6-40a1-82aa-587ce5f955ff.lovableproject.com/#access_token=abc&refresh_token=def&type=recovery"),
    "https://pulse-speed.com/reset-password#access_token=abc&refresh_token=def&type=recovery",
  );
});

test("a recovery link that lands on the pulse-speed.com homepage continues to its reset page", () => {
  assert.equal(
    recoveryLinkForward("https://pulse-speed.com/#access_token=abc&type=recovery"),
    "https://pulse-speed.com/reset-password#access_token=abc&type=recovery",
  );
});

test("an expired email link continues to the reset page so the visitor can request a new one", () => {
  assert.equal(
    recoveryLinkForward("https://pulse-scan-hub.lovable.app/#error=access_denied&error_code=otp_expired"),
    "https://pulse-speed.com/reset-password#error=access_denied&error_code=otp_expired",
  );
});

test("ordinary visits and the reset page itself are never forwarded", () => {
  assert.equal(recoveryLinkForward("https://pulse-speed.com/"), null);
  assert.equal(recoveryLinkForward("https://pulse-speed.com/academy#faq"), null);
  assert.equal(recoveryLinkForward("https://pulse-speed.com/#access_token=abc&type=signup"), null);
  assert.equal(recoveryLinkForward("https://pulse-speed.com/reset-password#access_token=abc&type=recovery"), null);
});
