---
name: audit-logging-setup
description: Add and verify privacy-preserving audit logs for security-relevant actions, failures, and rate-limit events without leaking secrets or overwhelming local storage.
---

# Audit Logging Setup & Verification

## When to use
- After adding or changing privileged routes, provider calls, key setup, MCP panel actions, or error handling.
- When investigating an incident, repeated failure, rate-limit trip, or suspicious request pattern.
- Before release, to confirm observability exists without violating the local-first privacy model.

## Scope
- Log security-relevant events locally and minimally; do not send telemetry to third parties.
- Preserve the app's documented privacy posture: avoid logging map coordinates, user content, API keys, tokens, or full request/response bodies.
- Build on existing debug-log conventions such as `server/providers/openai/debug-log.js`: redaction, size caps, rotation, and opt-in behavior.
- Logs belong under `.gev-logs/` and must remain git-ignored and inaccessible through Vite's `fs.deny` and server routes.

## Procedure
1. **Event inventory** — identify events worth recording:
   - Denied cross-site, Host, loopback, or trusted-peer checks.
   - Rate-limit triggers and global cap activation.
   - Failed upstream/proxy requests with sanitized error class and status, not raw bodies.
   - Credential/key setup success or failure without exposing key material.
   - MCP panel actions and refusals.
   - Path allowlist/traversal denials and command-execution denials.
2. **Field design** — for each event define: timestamp, event name, route/handler, outcome, sanitized reason code, request ID if available, and peer class (loopback/LAN/unknown). Do not record full IPs unless already necessary and documented; avoid user identifiers and payloads.
3. **Redaction review** — verify a centralized redaction helper runs before any write. Check headers, query strings, body fields, URLs, error messages, and nested provider responses for keys, tokens, emails, coordinates, and private data. Confirm debug logs are opt-in and never enabled just because an API key exists.
4. **Storage controls** — verify log directory, file permissions, size cap, rotation, and retention. Confirm logs are excluded from git, archives, Vite dev file serving, and any downloadable export.
5. **Access controls** — confirm no `/api` or debug route can read logs remotely. Verify loopback/local requirements and same-site gates if any UI displays logs.
6. **Usefulness test** — generate benign local events (bad Origin, rate-limit burst, blocked proxy target) and confirm logs contain enough context to diagnose without sensitive data. Then attempt to read logs through a browser/cross-site request and confirm denial.
7. **Documentation** — update `SECURITY.md` or ops docs with event meanings, retention, and how to review logs safely.

## Expected report
- Event catalog with fields, source file:line, and sensitivity notes.
- Confirmation of redaction, caps, rotation, ignore rules, `fs.deny`, and route-level access denial.
- Test results for representative benign events and negative access attempts.
- Patches to logging helpers, routes, config, or docs.

## Hardening guidance
- Log decisions and sanitized reasons, not raw input.
- Keep logs local, bounded, and non-renderable; never expose them through `/api` or static routes.
- Use consistent event names and reason codes so future audits can query them.
- Rotate and prune old logs; update retention guidance if a new log source is added.
- Add a regression test that asserts a known secret pattern never appears in generated logs.
