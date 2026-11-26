---
name: csrf-protection-audit
description: Audit state-changing and cost-bearing routes for cross-site request forgery protections and verify same-site, Host, and origin gates work as intended.
---

# CSRF Protection Audit

## When to use
- After adding or changing POST/PUT/PATCH/DELETE routes, provider actions, key setup, MCP panel actions, or middleware order.
- When exposing the app on LAN/Docker or changing `HOST`, allowed hosts, or trusted-peer configuration.
- Before release and when a cross-site request behaves unexpectedly.

## Scope
- Defensive verification against the app's own routes only; do not send requests to third-party sites.
- God's Eye View is local-first and primarily uses same-site/same-origin checks rather than a traditional session cookie+token model. Verify that model is enforced consistently.
- Cover `server/providers/common/same-site.js`, Host/allowed-host checks in `build/vite.js` and `build/allowedHosts.js`, key-setup gates, and MCP panel transport checks.
- Treat any route that spends a provider quota, writes config, writes logs, or performs a privileged action as state-changing.

## Procedure
1. **Route inventory** — enumerate all non-GET routes and any GET route with side effects (cost-bearing provider calls, debug toggle, file write, cache mutation). Record file:line and whether it is state-changing.
2. **Gate matrix** — for each route record applied checks:
   - Same-site/Origin/Referer/`Sec-Fetch-Site` validation from `same-site.js`.
   - Host/allowed-host validation and DNS-rebinding protection.
   - Loopback peer requirement or `GEV_KEY_SETUP_TRUSTED_PEERS` for sensitive setup routes.
   - Rate limiting and request-body caps.
   Note whether checks run before any side effect.
3. **Cross-site test** — from a local test page on a different origin/port, issue benign requests to each state-changing route. Confirm denial and no side effect (no upstream call, no config write, no log event indicating success).
4. **Missing-header test** — omit/mismatch `Origin`, `Referer`, and Host, and try spoofed header values where applicable. Confirm fail-closed behavior and that middleware does not trust `X-Forwarded-For` for these decisions.
5. **Positive test** — confirm legitimate app-origin requests still work, including intended LAN/Docker access when explicitly configured.
6. **Middleware order** — verify gates execute before body parsing, upstream calls, rate-limit counters tied to untrusted headers, and writes. Confirm error responses are generic and do not reflect attacker input.
7. **Regression coverage** — add or update tests for each denied case and rerun lint/typecheck/tests.

## Expected report
- Route-to-gate matrix with severity and side-effect notes.
- Cross-site and missing-header test results.
- Findings where a route lacks a gate, applies it too late, or allows unsafe fallback.
- Patches to middleware/routes and documentation of intentional trust assumptions.

## Hardening guidance
- Default to deny for state-changing requests with missing or mismatched origin/host context.
- Do not rely on hidden form fields, CSS, or client-side checks for CSRF defense.
- Apply same-site/Host gates before consuming request bodies or calling upstream providers.
- Keep credential/model endpoints and MCP control actions behind stricter local/trusted-peer gates.
- Re-run the audit whenever routing, host configuration, or middleware order changes.
