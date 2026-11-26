---
name: command-injection-audit
description: Audit shell execution, process spawning, and dynamic script invocation so user input cannot inject commands or arguments into the app's own tooling.
---

# Command Injection Audit

## When to use
- After adding or changing `exec`, `spawn`, `execFile`, `child_process`, shell scripts, npm script wrappers, Pinokio launchers, Docker entrypoints, or build tasks.
- When a route, form, MCP action, or config field can influence a command name, argument, path, or environment variable.
- Before release and after any CI/dev-script change that accepts input.

## Scope
- Defensive review of the app's own command execution only; never execute attacker-supplied commands or target external systems.
- Cover server routes, build scripts, tests, Pinokio `launch`, Docker entrypoints, and any helper that shells out to system tools.
- Include indirect injection through filenames, URLs, env vars, and JSON fields that become arguments.

## Procedure
1. **Execution inventory** — grep for `child_process`, `exec(`, `execSync`, `spawn(`, `spawnSync`, `fork(`, shell script invocation, `sh -c`, `bash -c`, `npm run`, `pnpm`, `yarn`, `docker`, `pinokio`, and template literals near command strings. Record file:line and input source.
2. **Input source tracing** — follow values from HTTP params/headers/bodies, MCP panel actions, config files, environment variables, provider responses, and filenames into each execution site. Mark any path where data is interpolated into a command string.
3. **Unsafe pattern check** — flag:
   - String concatenation or template literals passed to shell-executing APIs.
   - `shell: true` with user-influenced arguments.
   - Unquoted variables in shell scripts and Makefiles.
   - User-controlled command names, flags, paths, or env vars.
   - Arguments beginning with `-` that could become options.
   - Missing timeouts, output limits, or working-directory constraints.
4. **Safe refactor** — replace with argument-array APIs such as `execFile(command, [arg1, arg2], { shell: false, cwd, timeout, maxBuffer })`; use fixed command allowlists and map user choices to predefined arguments. Validate/allowlist paths with the containment rules from `path-traversal-check`; use `--` to end options where supported. Avoid passing secrets as CLI args when an env/file mechanism exists.
5. **Negative tests** — run bounded local tests with benign metacharacter/argument probes in fields that reach execution sites. Confirm the tool is invoked exactly once with expected arguments and no shell interpretation. Do not run destructive commands.
6. **Verify** — run the affected script/tests, typecheck/lint, and confirm no new execution paths were introduced. Add regression tests that assert argument arrays and `shell: false`.

## Expected report
- Execution inventory with file:line, command, input sources, and shell usage.
- Findings classified as safe, risky, or exploitable with minimal reproducible local test notes.
- Applied refactors to argument-array APIs with allowlists, timeouts, and output caps.
- Verification results and follow-ups for any intentionally retained shell usage.

## Hardening guidance
- Never build shell command strings from user input; pass discrete arguments without a shell.
- Use allowlists for commands and flags; reject unknown choices instead of passing them through.
- Set `cwd`, `timeout`, and `maxBuffer`; drop unnecessary environment variables.
- Keep privileged tooling behind existing loopback/same-site gates and trusted-peer checks.
- Treat every new `exec`/`spawn` call as a security review trigger; add a test that locks its argument shape.
