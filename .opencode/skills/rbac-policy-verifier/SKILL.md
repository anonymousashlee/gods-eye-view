---
name: rbac-policy-verifier
description: Verify that role, origin, and transport gates allow only intended callers to reach privileged routes and panel actions in God's Eye View.
---

# Authorization, Role & Policy Verifier

## When to use
- After adding or changing `/api` routes, proxy middleware, key setup, debug endpoints, MCP panel actions, or trusted-peer checks.
- When exposing the app to LAN, Docker, or Pinokio with different host/origin settings.
- Before release and when reviewing a permission-related bug report.

## Scope
- Verify authorization at server boundaries, not just in the UI.
- Treat God's Eye View as local-first: there is no general user/role system, so policy is expressed through loopback/LAN trust, same-site checks, Host gates, origin pinning, and explicit trusted-peer lists.
- Confirm the MCP panel's local transport gate is a safety boundary, not a substitute for authentication.
- Do not add broad admin roles or implicit trust to simplify development.

## Procedure
1. **Policy map** — enumerate protected surfaces:
   - Credential/model/key endpoints in `server/standalone/key-setup.js` and provider routes.
   - Cost-bearing and keyless provider routes gated by `server/providers/common/same-site.js`.
   - `/mcp` and MCP panel actions in `server/mcp/plugin.js` and `server/mcp/panel.js`.
   - Dev internal routes and diagnostics/debug logs.
   - Proxy routes that resolve an allowlisted URL or origin.
2. **Gate inventory** — for each surface record the checks applied: loopback peer address, `Origin`/`Referer`/`Sec-Fetch-Site` checks, `Host`/allowed-host checks, `GEV_KEY_SETUP_TRUSTED_PEERS`, rate limits, and method restrictions. Note where the check runs (before body parsing, before proxying, before writes).
3. **Negative test matrix** — with local test servers only, exercise:
   - Cross-site/browser POST from another origin.
   - Missing or spoofed `Origin`/`Referer` where the gate relies on them.
   - Non-loopback peer when loopback is required.
   - Unexpected `Host` header and DNS-rebinding-style host mismatch.
   - Direct requests to `/mcp`, credential endpoints, debug logs, and internal routes.
   - Allowed and disallowed proxy targets, including redirect targets.
4. **Positive test matrix** — confirm legitimate local flows still work: normal app load, map/provider calls from the app origin, key setup from an explicitly trusted peer, and intended LAN access when `HOST=0.0.0.0` is deliberate.
5. **Fail-closed review** — check that missing config, missing headers, or unknown peer addresses deny rather than allow. Verify rate limits and caps cannot be bypassed by changing header case or adding `X-Forwarded-For`.
6. **UI consistency** — confirm hidden/disabled UI controls correspond to server-enforced restrictions; never rely on CSS or client state for authorization.

## Expected report
- Surface-to-gate matrix with file:line references.
- Pass/fail results for negative and positive tests.
- Findings where a gate is missing, too broad, applied too late, or bypassable.
- Minimal patches to middleware/routes plus documentation of intentional trust assumptions.

## Hardening guidance
- Default to deny for privileged routes; require an explicit opt-in for LAN or Docker trusted peers.
- Apply origin/same-site/Host checks before reading request bodies or performing upstream calls.
- Keep `/mcp` available only over local transports; require loopback for the panel and refuse internal/credential routes in `panel_request`.
- Do not trust `X-Forwarded-For` for policy or rate-limit identity unless a trusted reverse proxy is explicitly configured.
- Add regression tests for each denied case and rerun them whenever routing or host configuration changes.
