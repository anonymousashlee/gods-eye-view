---
name: xss-prevention-and-fuzzing
description: Find and fix cross-site scripting sinks in God's Eye View templates, DOM updates, and API responses, then verify with bounded local fuzzing.
---

# XSS Prevention & Local Fuzzing

## When to use
- After adding or changing UI rendering, Markdown/HTML rendering, map popups, notifications, error messages, or any code that inserts text into the DOM.
- When a provider response, URL parameter, proxy result, or stored setting is displayed back to the user.
- Before release, or when a CSP violation or unusual markup appears in a view.

## Scope
- Defensive only: test the app's own render paths with local, bounded payloads; never send payloads to third-party sites.
- Treat all external data as untrusted: provider responses, proxy results, URL fragments/query strings, localStorage, logs, and MCP panel messages.
- Prefer framework-safe bindings and `textContent`; keep the existing strict API response policy (`Content-Security-Policy: default-src 'none'; sandbox` and `X-Content-Type-Options: nosniff`).
- Do not weaken CSP, sanitizers, or escaping just to make a test pass.

## Procedure
1. **Sink inventory** — search `src/` and `server/` for `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `dangerouslySetInnerHTML`, `eval`, `new Function`, template literals assigned to DOM nodes, and HTML-producing helpers. Include map popup content and toast/notification renderers.
2. **Source tracing** — for each sink, trace whether data can come from request params, provider/proxy responses, stored config, logs, or user input. Mark escaped, sanitized, encoded, or trusted-at-source.
3. **Safe rewrite** — replace HTML insertion with `textContent` or framework bindings where possible. If rich markup is required, use an existing vetted sanitizer with an explicit allowlist; do not hand-roll regex sanitizers. Ensure URLs are parsed and restricted to `http(s)`/`mailto` as appropriate before use in `href`/`src`.
4. **Response correctness** — confirm `/api` routes return JSON with `nosniff` and the restrictive CSP, and that error responses do not reflect raw input into HTML. Verify no route serves user-influenced content as `text/html`.
5. **Local fuzz harness** — with a local dev/preview server only, feed a small, fixed set of benign marker payloads through each reachable field (query strings, form inputs, stored settings, mocked provider responses). Use unique sentinel strings rather than live exploit code. Assert that no script executes, no event handler is created, and output is escaped or removed.
6. **Verify** — run the project's test/lint/typecheck commands and re-check CSP console output. Add regression tests for each fixed sink.

## Expected report
- Sink inventory with file:line, source, and current mitigation.
- Fuzz matrix of input fields, sentinel payloads, observed output, and pass/fail verdicts.
- Patches converting unsafe sinks to safe bindings or allowlisted sanitization.
- Confirmation that API headers, CSP, and regression tests remain intact.

## Hardening guidance
- Never interpolate untrusted data into HTML strings; use text nodes or vetted templates.
- Keep API responses non-renderable and free of reflected raw input.
- Restrict dynamic URLs and iframe/message origins; continue using `frame-ancestors 'none'`.
- Keep fuzzing local, bounded, and documented; remove temporary payload fixtures before finishing.
- Re-run the sink inventory whenever a new UI component or provider integration is added.
