---
name: secrets-management-scan
description: Check that credentials, keys, and private data are stored server-side, excluded from the client bundle and repository, redacted in logs, and rotated safely.
---

# Secrets & Credentials Management

## When to use
- After changing environment loading, `.env`, Docker/Pinokio config, or provider key setup.
- Before committing, releasing, or sharing logs, screenshots, bundles, or archives.
- When adding a provider, browser-injected key, debug log, or diagnostic endpoint.

## Scope
- Respect God's Eye View's secret model: server-only credentials never enter the browser bundle.
- Only `GOOGLE_MAPS_API_KEY`, `CESIUM_ION_TOKEN`, and `MAPILLARY_CLIENT_TOKEN` are deliberately exposed to the browser; they must be restricted by origin/referrer/quota rather than hidden.
- Treat `.env`, `.env.*`, `ENVIRONMENT`, `.gev-logs/`, `.gev-cache/`, and build output as sensitive.
- Never print, echo, commit, or send real secret values; report presence, location, and remediation only.

## Procedure
1. **Inventory flows** — map keys from config sources to server use, browser injection, logs, and persistence. Expected sources:
   - Shell environment and `.env`
   - Pinokio `ENVIRONMENT`
   - Docker `environment` / `env_file`
   - `server/providers/*` and `server/standalone/key-setup.js`
   - Vite `define` in `build/vite.js`
2. **Repo scan** — search tracked files for assignment patterns such as `KEY=`, `TOKEN=`, `SECRET=`, `PASSWORD=`, private-key PEM headers, cloud credential prefixes, and bearer tokens. Exclude `.env` contents from output; use `git ls-files` plus `--only-matching` patterns that reveal file and line but never values.
3. **Client bundle check** — verify only the three allowed public browser keys are injected. Search `build/vite.js` for `define:`, then search `dist/assets/` for suspicious tokens after a clean build. Browser keys must appear only in the allowlist and must carry referrer/origin restrictions in their provider consoles.
4. **Config and ignore check** — verify `.gitignore`, Vite `server.fs.deny`, Docker `env_file` handling, and any archive/export scripts exclude secret files. Confirm no seeded or example key is a real credential.
5. **Logging check** — inspect `server/providers/openai/debug-log.js` and any logger. Confirm request/response bodies, headers, `Authorization`, keys, and tokens are redacted or omitted before writing. Confirm logs stay under `.gev-logs/`, are size-capped, rotated, and are ignored by git.
6. **Panel and transport check** — confirm `server/mcp/panel.js` requires a local loopback peer and that `panel_request` refuses credential/model endpoints, `/mcp`, and dev internal routes. Confirm secure-store writes cannot be reached cross-site.
7. **Lifecycle review** — document how keys are rotated, revoked, and removed from browser caches, logs, and backups. Check that debug logging is opt-in and never enabled solely by presence of a key.

## Expected report
- Secret inventory by name, source, consumer, and exposure class (server-only / browser-restricted / unknown).
- Findings with file:line and severity; all values redacted.
- Confirmation or gap list for repo exclusions, `fs.deny`, bundle injection allowlist, log redaction, panel gates, and rotation guidance.
- Concrete patches to config, redaction helpers, docs, or key restrictions.

## Hardening guidance
- Keep secret-bearing provider calls server-side behind existing middleware; never add `define` entries beyond the documented browser allowlist.
- Restrict browser keys by HTTP referrer/origin and quota; rotate them if they ever appear in logs, tickets, screenshots, or a public build.
- Fail closed when a required server key is missing; do not fall back to an unauthenticated or client-side path.
- Allow LAN access only deliberately (`HOST=0.0.0.0`) with trusted-peer configuration; do not treat LAN reachability as authentication.
- Add regression tests that assert the allowed browser-key set and that secret patterns never appear in built assets or redacted logs.
