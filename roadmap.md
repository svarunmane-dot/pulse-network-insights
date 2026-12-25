
- [x] Phase 1c: progress, cancel, instrumentation, 24b large-capture test, heap-ceiling reconciliation
- [x] Network diagram: devices cannot be connected (user report)
- [x] User: focus on diagram cable issue only; analyzer handled elsewhere
- [x] Troubleshooting Cookbook (/troubleshooting): 100 Cisco IOS/IOS-XE records imported, search/filters/problem/quick views verified; NOT published — awaiting user approval per handover
- [x] Header navigation: grouped desktop dropdowns and matching mobile collapsible sections
- [x] Homepage speed test: shared thresholds, corrected ping/jitter, manual start, and compact results
- [x] IPAM Turn 1: isolated access/trial/session schema and authorization
- [x] IPAM Turn 1: account entry and admin controls, verified with real sign-in, MFA, paid activation and blocking
- [x] IPAM password recovery: request a reset link and set a new password through a public recovery page; browser-tested with mocked email delivery
- [x] IPAM account emails: use the existing production site for reset and confirmation requests
- [x] IPAM recovery links landing on a Lovable address or the homepage continue to the production reset page; browser-tested with a simulated link, real email not yet tested
- [ ] Publish the Lovable-hosted site and deploy to Cloudflare so the forwarding is live, then test with a real reset email
- [ ] Allow the external production domain in Cloud Auth Redirect URLs; owner must add https://pulse-speed.com/** in More → Users → Auth settings → Advanced
- [x] IPAM administrator authorization: confirmed owner's email assigned
- [x] IPAM accounts: email-only profile data confirmed
- [x] Assign confirmed owner's email as IPAM administrator
- Social IPAM sign-in: on hold at the owner’s request; email-only sign-in stays unchanged

Current milestone:
- [x] IPAM Turn 2: subnet and allocation workspace, search, editing and deletion; verified with signed-in accounts on desktop/mobile and 13 passing validation/security tests

- [x] IPAM Turn 3a: signed license keys (admin issue/show/cancel, one-time account-bound redemption) and JSON backup export; verified in the running app and with 21 passing tests

Planned later milestones:
- Turn 3b: downloadable desktop app — on hold at the owner’s request
- [x] Backup import/restore: validates exported JSON, previews counts, merges without overwriting or replaces with explicit confirmation. Verified in browser with a disposable account and live integration tests; Cloudflare deployment not performed.

Current fixes:
- [x] Shared TCP checks: distinguish checker limitations from outages; confirm web fallback and non-web results.
- [x] App Monitoring: truthful browser-session scope, unknown checks never create outages, local history migration.
- [x] Remove raw runtime/proxy errors from public network tool results and align privacy wording.
- [ ] Deployment and production re-test: waits for Cloudflare deployment; do not deploy without owner approval.
- [ ] Legacy scheduled WAN checks: scheduler must send X-Probe-Secret with the existing PROBE_API_SECRET instead of a public key. New code refuses unauthenticated privileged calls; do not deploy the legacy checker until that private scheduler configuration is ready.
