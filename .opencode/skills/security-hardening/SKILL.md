---
name: security-hardening
description: Apply a broad defensive review of God's Eye View's local-first security posture, prioritizing missing authz gates, exposed config, unsafe defaults, and weak response headers.
---

# Security Hardening Review

## When to use
- Before release, after a significant feature, or when asked to "harden" the app.
- When changing server middleware, Vite config, Docker/Pinokio setup, providers, or security documentation.
- As a starting triage skill that decides which focused security skills to run next.

## Scope
- Defensive-only review of the app's own code, config, and runtime behavior; never attack third parties.
- Respect the documented local-first model in `SECURITY.md`: this is a client for public data, not a hardened multi-tenant production service.
- Preserve existing protections: CSP, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `/api` sandbox CSP, Host checks, `fs.deny`, rate limits, response caps, same-site gates, redacted logs, and server-only secrets.
- Do not introduce broad authentication, remote admin roles, or new network exposure without explicit user approval.

## Procedure
1. **Baseline** — read `SECURITY.md`, `package.json`, Vite config, Docker/Pinokio setup, and `.env.example`. Record the intended exposure model (loopback, deliberate LAN via `HOST=0.0.0.0`, Docker trusted peers) and the documented mitigations.
2. **Attack-surface map** — enumerate `/api` routes, provider/proxy routes, key setup, MCP transport/panel, static/dev file serving, logs/cache, and browser-injected keys. Note which surfaces are local-only, same-site, or trusted-peer gated.
3. **Control verification** — spot-check:
   - Response headers and CSP on `/`, `/api`, and error responses.
   - Host/allowed-host and DNS-rebinding checks.
   - Redirect refusal, URL/origin pinning, response size caps, and timeouts.
   - Same-site gates and rate limits on cost-bearing/keyless routes.
   - Secret exposure in bundle, repo, logs, and panel.
   - Vite `fs.deny` coverage for sensitive files/dirs.
   - Error messages that might leak paths, keys, or upstream details.
4. **Change review** — for the current diff or feature, identify new sinks: URL parameters, DOM HTML insertion, file paths, shell/process calls, regexes on untrusted input, and new dependencies. Route each to the relevant focused skill:
   - `xss-prevention-and-fuzzing`
   - `ssrf-prevention`
   - `csrf-protection-audit`
   - `secrets-management-scan`
   - `dependency-audit-sca`
   - `csp-header-generator`
   - `rbac-policy-verifier`
   - `audit-logging-setup`
   - `regex-dos-scanner`
   - `path-traversal-check`
   - `command-injection-audit`
5. **Prioritize** — rank findings by exploitability from a realistic local/LAN position, impact, and whether a documented control was bypassed. Separate true regressions from accepted local-first tradeoffs.
6. **Remediate minimally** — apply small, targeted patches that restore or strengthen existing controls. Avoid unrelated refactors. Update docs/tests for any new control.
7. **Verify** — run the project's test/lint/typecheck commands and a brief local smoke check of affected routes. Confirm no new secrets, wide-open hosts, or weakened CSP were introduced.

## Expected report
- Threat surface summary and which controls are present/missing.
- Prioritized findings with file:line evidence and severity.
- Focused skills recommended or executed for each finding.
- Applied hardening changes with verification results and residual accepted risks.

## Hardening guidance
- Keep privileged behavior local, same-site, or explicitly trusted-peer gated; fail closed when context is missing.
- Deny by default for unknown hosts, origins, proxy targets, file paths, and commands.
- Keep secrets server-side except the three documented browser keys, which must be restricted.
- Preserve response caps, timeouts, redaction, and non-renderable API responses.
- Prefer regression tests and documentation updates over one-off manual fixes.
