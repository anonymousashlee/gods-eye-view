---
name: ssrf-prevention
description: Verify that proxy and provider routes cannot reach arbitrary internal or loopback services, and that redirects, DNS rebinding, and response size remain constrained.
---

# SSRF Prevention for Provider & Proxy Routes

## When to use
- After adding or changing a proxy route, provider adapter, URL parameter, allowlist, redirect handling, or upstream fetch helper.
- When a user-controlled value can influence scheme, host, port, path, query, or headers of a server-side request.
- Before release and after any Host/origin policy change.

## Scope
- Defensive review and local verification only; never use the app to probe third-party or internal networks beyond your own machine/test setup.
- Preserve God's Eye View's local-first model: server-side requests should go only to explicitly registered providers or allowlisted origins.
- Reuse existing controls in `build/allowedHosts.js`, `server/providers/common/http.js`, `server/providers/common/request.js`, `server/providers/common/same-site.js`, and per-provider query builders such as `server/providers/overpass/query.js`.
- Keep response caps, timeouts, sanitized errors, and refused redirects intact.

## Procedure
1. **Fetch inventory** — find `fetch`, `axios`, `http.request`, `https.request`, `undici`, and proxy helpers in `server/` and `build/`. Record where URL components originate.
2. **Allowlist review** — confirm an explicit allowlist of hosts/origins and expected schemes (`https` preferred). Check that a user cannot change the host by embedding credentials, alternate casing, IDN/punycode, IPv4/IPv6 forms, or `@` in the URL. Confirm ports are restricted to intended values.
3. **Redirect and rebinding check** — verify redirects are refused or revalidated against the same allowlist. Check Host-header and allowed-host/DNS-rebinding protections from `build/allowedHosts.js` and the Vite middleware. Avoid patterns that resolve DNS once and connect elsewhere later.
4. **Request hardening** — confirm request-body reads are capped (`server/providers/common/request.js`), upstream responses are capped (`server/providers/common/http.js`), timeouts are set, and errors are sanitized. Confirm browser-supplied headers such as `X-Forwarded-For` are not trusted for policy.
5. **Gate review** — verify cost-bearing and keyless routes are behind `same-site.js` gates and rate limits; confirm credential endpoints are not reachable through the proxy or MCP panel.
6. **Negative tests** — locally attempt requests to disallowed hosts, loopback/link-local/private ranges, unexpected schemes/ports, embedded credentials, and redirect targets. Confirm denial happens before any bytes are sent upstream. Use harmless local targets only.
7. **Positive tests** — confirm legitimate registered provider calls still work from the app origin with correct headers and caps.

## Expected report
- Fetch-site matrix with file:line, URL source, allowlist, and applied gates.
- Pass/fail results for disallowed scheme/host/port, credential embedding, redirect, and rebinding probes.
- Findings with patches to allowlists, URL parsing, redirect handling, or gates.
- Confirmation of response caps, timeouts, sanitized errors, and rate-limit behavior.

## Hardening guidance
- Parse URLs first, then compare normalized scheme/host/port against an exact allowlist; reject anything unexpected.
- Refuse redirects rather than following them blindly; if following is required, revalidate each hop.
- Do not accept a raw URL from a client and pass it to `fetch`; map a named provider key to a server-defined URL template.
- Keep loopback/private network targets denied unless an explicit local test mode requires them.
- Add regression tests for each denied category whenever allowlist or proxy code changes.
