---
name: regex-dos-scanner
description: Detect and rewrite catastrophic-backtracking regular expressions in user-reachable validation, routing, parsing, and logging code.
---

# Regular Expression DoS Scanner

## When to use
- After adding or editing regexes in validation, route matching, header parsing, proxy URL handling, log parsing, or UI input filters.
- When a request hangs, CPU spikes, or a timeout occurs on short adversarial input.
- Before release, for any regex that processes untrusted strings.

## Scope
- Only analyze and harden the app's own patterns; do not send crafted payloads to external services.
- Focus on server-side and shared code first, then client-side patterns that can freeze the UI.
- Test locally with bounded inputs and timeouts; never run unbounded fuzzing that can hang the session.

## Procedure
1. **Pattern inventory** — find `new RegExp(...)`, `/literal/`, `.match`, `.replace`, `.test`, `.exec`, and validator/schema patterns in `server/`, `src/`, `build/`, and shared utilities. Include dependencies only when the app passes attacker-influenced data into them.
2. **Reachability triage** — mark each pattern as untrusted-input-facing, internal-only, or build-time-only. Prioritize patterns applied to request bodies, headers, URLs, query strings, proxy targets, log lines, or user-entered map addresses.
3. **Risk analysis** — flag constructs with nested or adjacent quantifiers, ambiguous alternation with repetition (`(a|aa)+`), unbounded repeats before/after another repeat, backreferences in repeated groups, and long patterns with optional groups that can overlap. Look for missing anchors and missing input length caps.
4. **Local bounded test** — create a short harness that feeds increasing lengths of plausible worst-case characters to each candidate pattern with a hard timeout (for example 100–200 ms). Record input length versus elapsed time; stop as soon as growth is clearly superlinear. Use existing project test tooling if available.
5. **Rewrite** — replace risky regexes with linear alternatives: explicit parsing, `String` methods, anchored character classes, possessive/lookahead-safe equivalents where supported, or a bounded-length precheck followed by a simpler pattern. Split complex validation into stages.
6. **Verify** — rerun the bounded harness, then run typecheck/lint and the relevant test suite. Confirm behavior on valid inputs is unchanged and add regression tests with adversarial cases.

## Expected report
- Pattern inventory with file:line, reachability, and risk classification.
- Bounded timing results for candidates (length, elapsed time, verdict).
- Rewrites with rationale and before/after behavior notes.
- Confirmation that tests and static checks pass.

## Hardening guidance
- Cap input length before regex evaluation on any untrusted field.
- Prefer explicit parsers for structured data such as URLs, coordinates, and addresses; reuse existing validators like `src/data/tapAddress.js` where appropriate.
- Anchor patterns and avoid ambiguous alternation inside repetitions.
- Keep timeouts in harnesses and tests; a security test must not be able to hang CI.
- Do not suppress findings by disabling lint/security rules globally.
