# Project architecture rules

- Keep IPAM account email destinations in one browser-safe helper so preview requests also return to the configured production site.
- Recovery links that land anywhere other than the reset page are forwarded by the root layout using the same helper; the auth allow-list can fall back to another address, so the reset page must not depend on it.

- Keep shared header navigation destinations and descriptions in one data structure so desktop and mobile menus remain identical.
- Keep homepage speed quality bands and use-case requirements in the shared thresholds module so analysis, badges, and FAQs cannot drift.
- Keep IPAM roles, memberships, trial checks and single-session authorization isolated from existing monitoring; IPAM access must be enforced by database RLS and protected RPCs, not UI state.
- Claim IPAM sessions using verified auth session IDs and authoritative session creation timestamps; older sessions must never reclaim access from a newer login.
- IPAM administrator mutations require an IPAM-specific role, current session and AAL2 verification; retain append-only action records.
- Keep IPAM authentication on a public entry page and private workspace/admin pages under the authenticated layout; protected RPCs are never called from public loaders.
- Keep IPAM subnet/address parsing in a browser-safe shared module and persistence in authenticated server functions using the caller's RLS client; this preserves identical validation without bypassing trial or session checks.
- Keep the IPAM license key format and verification in the browser-safe `src/lib/ipam-license.ts`, and the signing seed only in server code (`*.server.ts`, read from a secret); offline clients may embed the public key, never the seed.
- A license key is only a signed claim: redemption must go through the protected database function, which enforces account binding, single use, cancellation and end date.

- Restore IPAM backups with one security-invoker database RPC using the authenticated caller; this makes replacement atomic and preserves owner RLS and access gates.

- Keep TCP reachability classification in the shared probe module, with an explicit unknown outcome; infrastructure failures must never become outage events.
