---
name: csp-header-generator
description: Generate and verify a least-privilege Content Security Policy and related security headers for God's Eye View's dev, preview, and production responses.
---

# CSP & Security Header Generator

## When to use
- When changing `build/vite.js`, HTML entry points, external script/style sources, map/tiles providers, or any server route that sets headers.
- When adding a browser library that uses inline scripts, eval, workers, WebAssembly, images, fonts, or connect origins.
- Before release or after a CSP violation report.

## Scope
- Generate policy from actual resource usage; do not weaken policy merely to silence errors.
- Preserve the local-first model: the app should not need to phone home to unknown origins.
- Preserve existing protections: `X-Frame-Options: DENY`, `frame-ancestors 'none'`, and the strict `Content-Security-Policy: default-src 'none'; sandbox` on `/api`.
- Consider three response classes: development Vite responses, static/preview app responses, and `/api` JSON responses.

## Procedure
1. **Header inventory** — inspect `build/vite.js` and route handlers for `setHeader`, `headers`, `helmet`, or middleware that writes security headers. Record current values and which responses they apply to.
2. **Resource inventory** — enumerate scripts, styles, images, fonts, media, workers, WebAssembly, fetch/XHR/WebSocket destinations, inline handlers, `eval`/`new Function`, and dynamic `import()` URLs. Include MapLibre/Mapbox/Cesium, Google Maps, Mapillary, Overpass/Nominatim, OSM tiles, and any configured proxy origin from `.env.example`.
3. **Generate policy** — build directives with least privilege:
   - `default-src 'self'`; `script-src 'self'` with no `unsafe-inline`/`unsafe-eval` unless required and isolated.
   - `style-src 'self'` plus explicitly approved external styles; avoid blanket inline styles.
   - `img-src`, `media-src`, `font-src`, `connect-src`, `worker-src`, `wasm-unsafe-eval` only for observed needs.
   - `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`, `form-action 'self'`.
   - Add `Upgrade-Insecure-Requests` and HSTS only for real HTTPS deployments, not local/Pinokio defaults.
4. **API policy** — keep `/api` responses non-renderable: `Content-Security-Policy: default-src 'none'; sandbox`, `X-Content-Type-Options: nosniff`, and no HTML rendering. Verify error and redirect responses also carry the policy.
5. **Nonce/hash strategy** — if inline code is unavoidable, prefer hashes for static snippets or per-response nonces; never add `'unsafe-inline'` globally. Confirm Vite dev transforms do not require permanent production weakening.
6. **Verify** — start dev/preview locally, open key routes and map layers, and inspect browser devtools console for CSP violations. Use curl to confirm headers on `/`, `/api/...`, and error responses. Run the existing QA scripts if available.
7. **Document** — update `SECURITY.md` with allowed origins and the reason for any exception.

## Expected report
- Current header matrix by response class.
- Generated CSP directive set with justification for each non-default source.
- Browser/curl verification results: passes, violations, and intentional exceptions.
- Patches to header middleware, HTML, or provider configuration, plus documentation updates.

## Hardening guidance
- Deny by default; add one origin at a time with a specific directive.
- Keep credentials out of URLs that appear in CSP reports or logs.
- Do not loosen `frame-ancestors` or `/api` sandboxing to support embedding or previews.
- Treat development-only allowances as such; do not copy them into production.
- Re-run verification whenever a provider URL, tile source, or proxy allowlist changes.
