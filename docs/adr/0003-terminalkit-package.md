# ADR-0003 — TerminalKit as a Separate Swift Package

- **Status:** Accepted
- **Date:** 2026-05-09
- **Deciders:** core team
- **Related:** ADR-0002 (no Linux emulator), `MASTER_PLAN.md` §8

## Context
The terminal feature is a closed, audited command runner (per ADR-0002).
We need it to:
- Run inside the main app *and* potentially within an extension or future
  macOS companion.
- Stay testable in isolation from UI and from the Action Registry.
- Have its own audit channel separate from the action audit log.
- Be easy to extend with new commands without touching unrelated code.

## Decision
Ship the terminal core as its own Swift Package — `TerminalKit` — with a
single-target library. It depends on `Core` (for `Capability`, `Logger`,
`CapabilityPolicy`) and is consumed by the main app, by tests, and (later)
by any tooling that needs to drive a terminal session programmatically.

### Public surface
- `Lexer`, `Parser` — pure, deterministic, throw structured errors.
- `Pipeline`, `CommandInvocation`, `Redirect` — AST.
- `TerminalCommand` protocol — `name`, `capabilities`, `run(args, stdin, context)`.
- `CommandRegistry` (actor) — closed registry + dispatcher (with pipes +
  redirects + capability gate + audit).
- `VirtualFileSystem` protocol — sandbox abstraction; `InMemoryVFS` for tests.
  Production wires a `WorkspaceVFS` (separate target, post-MVP).
- `CommandAuditEntry` + `CommandAuditSink` — terminal-specific audit
  schema (separate from action audit because the questions you ask are
  different: "what commands did this session run?" vs. "what actions did
  this user take?").
- `TerminalSession` (actor) — holds cwd/env/history; `execute(line)`
  returns an `AsyncThrowingStream<TerminalEvent>`.
- `TerminalEvent` — UI-facing union: `stdout`/`stderr`/`clear`/`exit`/
  `parseError`/`unknownCommand`.

### Built-in commands (v1)
`pwd`, `echo`, `ls`, `cat`. The terminal also implements three
session-level intercepts that bypass the registry: `cd`, `clear`,
`history`. These don't fit the per-command-stateless registry contract —
they mutate session state or signal the UI.

## Consequences

### Positive
- The terminal core has zero UI dependencies — testable end-to-end with
  XCTest.
- Audit + capability checks are *enforced* at the dispatcher; commands
  cannot bypass them by accident.
- Pipes, redirects, and parse errors all have well-defined behavior tested
  against goldens.
- Stream-based UI integration (`TerminalEvent`) leaves the rendering
  layer free (SwiftTerm or custom).

### Negative
- Two audit logs (action + terminal). UX must surface them coherently.
- `cd`/`clear`/`history` as session intercepts are slightly different from
  builtins; documented but a small learning step for new contributors.
- v1 dispatcher buffers per-command output before piping. Streaming
  per-line is a v2 enhancement when we have a real long-running command.

### Forbidden by this ADR
- A `bash`/`sh` builtin or any command that spawns a subprocess.
- Loading commands at runtime from a remote source.
- Granting a capability to a command that isn't documented in its
  `capabilities` set.

## Alternatives considered
| Option | Why rejected |
|---|---|
| **Bundle terminal inside Core** | Would force every extension to link the parser + commands even when not needed; bloats Share Extension. |
| **Use SwiftTerm's command host directly** | SwiftTerm is a renderer/emulator, not a command runner. We use it for output, not for dispatch. |
| **Embed `ios_system`** (a-Shell style) | Too broad a surface; we want closed registry + per-command capabilities (ADR-0002). |
