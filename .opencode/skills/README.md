# God's Eye View defensive security skills

Twelve project-scoped skills that audit and harden God's Eye View itself. They are strictly defensive: they inspect local code, config, and routes, and use bounded local tests only. They never attack third-party systems.

## Skills

| Skill | Purpose |
| --- | --- |
| `security-hardening` | Broad triage of the local-first attack surface; routes findings to focused skills |
| `xss-prevention-and-fuzzing` | Find unsafe DOM/HTML sinks and verify escaping with bounded local fuzzing |
| `ssrf-prevention` | Constrain proxy/provider requests to allowlisted origins and refuse unsafe redirects |
| `csrf-protection-audit` | Verify same-site, Host, origin, and trusted-peer gates on state-changing routes |
| `secrets-management-scan` | Keep credentials server-side, excluded from bundles/logs, and redacted |
| `dependency-audit-sca` | Audit direct/transitive dependencies for vulnerabilities and supply-chain risk |
| `csp-header-generator` | Generate and verify least-privilege CSP and security headers |
| `rbac-policy-verifier` | Verify local/LAN/trusted-peer authorization gates and MCP panel restrictions |
| `audit-logging-setup` | Add privacy-preserving, bounded, local security event logs |
| `regex-dos-scanner` | Detect and rewrite catastrophic-backtracking regexes |
| `path-traversal-check` | Enforce directory containment for file reads/writes and static serving |
| `command-injection-audit` | Ensure process execution uses fixed commands and argument arrays |

## Invocation

OpenCode discovers these skills automatically from this directory. Ask for a skill by name, for example:

- `/ssrf-prevention Audit the new proxy route`
- `/secrets-management-scan Check the config changes before commit`
- `/security-hardening Review this diff`

Keep tests local and bounded. Never paste real `.env` values, tokens, or private keys into a prompt, log, or issue.
