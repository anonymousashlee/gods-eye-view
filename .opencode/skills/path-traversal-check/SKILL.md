---
name: path-traversal-check
description: Verify that file reads, writes, static serving, exports, and cache/log access stay inside intended directories and reject traversal or symlink escapes.
---

# Path Traversal & File Access Check

## When to use
- After adding file upload/download, export/import, cache, log, config, or static-serving code.
- When changing Vite `fs.deny`, Docker volume mounts, Pinokio paths, or server route parameters that include filenames.
- Before release and after any bug report involving unexpected file access.

## Scope
- Defensive review of the app's own file access only; do not probe third-party hosts.
- Cover server routes, Vite dev/preview middleware, build scripts, secure-store writes, `.gev-logs/`, `.gev-cache/`, and any path derived from user input or provider responses.
- Respect the local-first model: the app should read only known project data and user-approved local files.

## Procedure
1. **Path inventory** — find `fs.readFile`/`writeFile`/`createReadStream`, `path.join`/`resolve`, `sendFile`, `res.sendFile`, `express.static`, Vite middleware file serving, `fs.watch`, `mkdir`, and archive/extract code. Record where the path string originates.
2. **Trust boundary check** — mark inputs from route params, query strings, headers, request bodies, env vars, provider responses, and UI selectors. Any user-influenced component must be validated before joining to a base directory.
3. **Containment review** — for each access point verify:
   - A fixed root is defined and `path.resolve(root, candidate)` remains under that root using a separator-aware prefix check.
   - `..`, absolute paths, Windows drive/UNC forms, encoded traversal (`%2e%2e`, double encoding), and null bytes are rejected.
   - Symlinks cannot escape the root; use `realpath` checks where writes or sensitive reads are involved.
   - Filenames are allowlisted or restricted to a safe character set; no raw concatenation into commands or shell strings.
   - Vite `fs.deny` covers `.env`, `.env.*`, `*.{crt,pem}`, `**/.git/**`, `**/ENVIRONMENT`, `**/.gev-logs/**`, `**/.gev-cache/**`, and `dist/**` as appropriate.
4. **Negative tests** — locally request or call each access point with benign traversal probes (`../`, encoded variants, absolute path, symlink to a temp file). Confirm denial before any file content is read or written.
5. **Positive tests** — confirm intended reads/writes still work for legitimate files under the allowed root, including logs/cache directories used by the app.
6. **Metadata check** — verify file permissions and ownership for written secrets/config, and that error messages do not reveal absolute paths or file contents.

## Expected report
- Path-access inventory with file:line, input source, root, and validation method.
- Pass/fail results for traversal, encoding, absolute-path, and symlink probes.
- Confirmation of `fs.deny` and ignore coverage for sensitive directories/files.
- Minimal patches that add root containment, allowlists, `realpath` checks, or safer APIs, plus regression tests.

## Hardening guidance
- Resolve first, then validate containment; do not validate a path before decoding/normalizing it.
- Prefer opaque IDs mapped to known paths over accepting user-supplied filenames.
- Keep logs/cache/config outside served roots and deny them explicitly in dev middleware.
- Fail closed with a generic error; do not echo the attempted path or filesystem layout.
- Add regression tests for every new file-serving or file-writing route.
