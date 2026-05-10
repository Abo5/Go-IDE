# ADR-0002 — No Linux Emulator: Custom Command Runner Instead

- **Status:** Accepted
- **Date:** 2026-05-09
- **Deciders:** core team
- **Related:** `MASTER_PLAN.md` §3 (iSH), §5 (App Store risk), §8 (Terminal Design)

## Context
We need a "terminal" experience inside the app for developer workflows.
Reference projects (iSH, a-Shell) take very different approaches:

- **iSH** ships a usermode x86 emulator + Linux syscall translation. Ships
  Alpine Linux on iOS. Powerful but heavy; the emulator is mostly
  hand-written assembly. App Store risk has historically been non-zero.
- **a-Shell** ships `ios_system` — a curated set of commands compiled into
  the app. Smaller surface, easier to defend at review.

## Decision
We do **not** ship a Linux emulator. We do **not** expose `fork`/`exec` to
user code. Instead, we ship a **custom command runner** with a closed,
audited registry of commands.

- Commands are Swift functions implementing a `Command` protocol.
- Each command declares its `capabilities` (read/write workspace, network,
  …) and is checked against the active `CapabilityPolicy`.
- The runtime is sandboxed to a workspace path. There is no escape via
  `cd ..`, env interpolation, or command substitution.
- v1 ships ≤12 commands: `ls`, `cd`, `pwd`, `cat`, `grep`, `mkdir`, `rm`,
  `cp`, `mv`, `gofmt`, `go` (compound: build/test/run via cloud), `action`,
  `workflow`, `clear`, `history`.
- All execution is audited: command, args (redacted), capabilities used,
  exit code, duration.

## Why this is better for our use case
- **App Store:** every command is documented. Review notes can reference an
  exhaustive list. There is no "unknown" surface.
- **UX on iPhone:** typed argument helpers (chips/dropdowns) work because
  args are structured, not arbitrary shell.
- **Performance:** Swift native; no emulation overhead.
- **Testability:** 12 commands × deterministic golden output = full
  coverage.

## What we still take from iSH (conceptually)
- Virtual root + capability boundary thinking.
- Audit-first command lifecycle.
- Submodule discipline if we add native dependencies (e.g., tree-sitter).

## What we explicitly do not take
- The x86 emulator and its assembly core.
- Alpine rootfs / fakefs.
- ELF loading / fork-exec semantics.

## Consequences
- Users cannot install or run arbitrary Unix tools. This is by design;
  the audience is "Go IDE + automation" not "Linux on iPhone."
- Adding a new command requires a code change + CI capability test + a
  manifest update — not a runtime install.
- The terminal will never become a general shell. If a future need calls
  for one, it must be a separate decision.
