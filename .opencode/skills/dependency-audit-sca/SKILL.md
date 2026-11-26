---
name: dependency-audit-sca
description: Audit the dependency tree for known vulnerabilities, suspicious or unmaintained packages, license conflicts, and supply-chain risks before changes ship.
---

# Dependency Audit & Software Composition Analysis

## When to use
- After adding, upgrading, or removing any package in `package.json`.
- Before release, when CI flags a vulnerability, or on a recurring schedule.
- When a package's install scripts, transitive dependencies, or update source look unusual.

## Scope
- Defensive, read-only review plus safe lockfile-preserving fixes; do not exploit a vulnerable dependency.
- Cover direct dependencies, transitive dependencies, build tooling, and dev/test dependencies.
- Include the vendored or special-case files in `public/lib/` (for example `cesium-shim.js`) if they are used at runtime.
- Respect the stack and commands in `package.json`.

## Procedure
1. **Inventory** — read `package.json`, the lockfile, and `packageManager`/engine constraints. List direct dependencies with their purpose and whether they are runtime, dev, build, or test only.
2. **Vulnerability scan** — run the project's audit command (for example `npm audit --omit=dev` for production exposure and full `npm audit` for developer risk). Record advisory IDs, severity, affected versions, and fixed versions. Do not paste full noisy logs; extract the signal.
3. **Maintenance and provenance** — for new or suspicious packages, check repository source, publish date, maintainer history, version age, and install scripts. Flag packages with name typos, newly transferred maintainers, or postinstall scripts that write outside `node_modules`.
4. **License and policy** — check that licenses are compatible with distribution and that required notices are retained. Flag GPL/AGPL or unusual licenses in client-shipped code for review rather than silently accepting them.
5. **Reachability** — determine whether each advisory is actually reachable from server routes, browser bundles, or build tooling. A dev-only transitive advisory is lower priority than one in the runtime server or shipped client bundle.
6. **Safe remediation** — prefer upgrading within semver-compatible ranges using the project's package manager and preserving the lockfile. If a major upgrade is needed, open a follow-up plan rather than mixing it into an unrelated change.
7. **Verify** — rerun audit, typecheck/lint, and the relevant test suite after any change. Confirm no unintended lockfile churn or new packages were introduced.

## Expected report
- Dependency inventory summary and audit command output digest.
- Prioritized findings with severity, reachability, advisory ID, and fixed version.
- Provenance/license concerns and notes on vendored runtime files.
- Applied safe upgrades with verification results, or a clearly labeled remediation plan for breaking changes.

## Hardening guidance
- Keep dependencies minimal; remove unused packages before adding alternatives.
- Pin the package manager and commit the lockfile; avoid `npm install --force` unless debugging a known conflict.
- Prefer scoped upgrades and reproducible installs; review transitive diff, not just the top-level version.
- Do not disable audit checks globally to silence findings; document and time-box exceptions.
- For unmaintained but security-critical packages, plan a replacement rather than carrying an indefinite exception.
