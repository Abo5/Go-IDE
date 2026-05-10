# ADR-0008 — Embedded shell strategy

**Status:** Accepted (2026-05-10), Phase 1 shipped.

## Context

The app's terminal originally talked to a closed-registry runner
(ADR-0002). When the user shipped to a real Android device they
immediately asked: "where is `ls`? where is `go`?" And then
explicitly: "embed the Termux environment **inside** the app, don't
delegate to the Termux app via intent. Same with iSH on iOS."

Two problems with the previous direction:

1. **Termux IPC** (Codex sends `RUN_COMMAND` to `com.termux/...`):
   requires the user to install Termux + flip
   `allow-external-apps=true` in `~/.termux/termux.properties`. Brittle
   onboarding, no built-in `go` toolchain, and crashes the moment
   Termux is sideloaded with the wrong signing key.
2. **Closed-registry runner**: `ls` returned `command not found`,
   alienating users who grew up with a shell.

The user's ask is reasonable: the app should ship its own shell
environment, the same way Termux itself ships one inside its own
sandbox.

## Decision

Three-phase rollout, all under the `com.codex.shell` Android package
and a future `CodexShell.framework` on iOS. The native API surface
stays stable across phases:

```
start(workdir) → sessionId
write(sessionId, data) → void
close(sessionId) → void
events(): codex.shell.{stdout,stderr,exit}
```

### Phase 1 — system shell (this round)

Spawn `/system/bin/sh` (mksh on AOSP) with `ProcessBuilder`. We get
real `ls` / `cat` / `mkdir` / `echo` / `kill` / `cd` / `mv` / `rm` /
`grep` / `find` / `df` / `ps` / etc. — all the basic Android system
binaries. No PTY: programs that need a TTY (vim, htop, top) won't
work. No `go`, no `pkg`, no `apt`.

Fitness for purpose: enough for the user to *navigate* the workspace,
inspect files, run shell scripts they author themselves. Not enough
for the "build my Go project" workflow.

Wired in `EmbeddedShellSession` (TS) → `CodexShellModule` (Kotlin).
The legacy `DevTerminalSession` stays the fallback for Jest tests and
non-Android platforms.

### Phase 2 — Termux bootstrap embedded (in-progress)

The user explicitly asked us to vendor the **entire Termux project,
not a letter less**, into the Codex tree. We did so under
`vendor/termux-app/` (verbatim copy of `github.com/termux/termux-app`
@ HEAD, ~5.6 MB source). Because Termux is GPL-3.0-only and Apache
2.0 cannot host GPL-3.0 derivatives, **Codex's overall license
changed to GPL-3.0-or-later** in this round (see `LICENSE` and
`NOTICE`; the prior Apache text is archived at `LICENSE.apache.bak`).
ADR-0006 is superseded by this decision.

Open work to make the vendored copy *runnable* inside Codex:

1. Wire `vendor/termux-app/app/...` as a Gradle module included
   from `android/settings.gradle`. We're not done yet — Termux's
   Gradle setup expects Termux's signing key for testkey access,
   uses AGP 8.13.2 (we ship 8.1.4), and depends on
   `termux/termux-shared`, `termux/termux-am-library`,
   `termux/termux-view`, `termux/termux-styling-runtime`, all
   currently unresolved when we sync.
2. Reuse Termux's `TerminalView` + `TerminalSession` as the actual
   widget for our Terminal tab, replacing
   `EmbeddedShellSession`/`DevTerminalSession`.
3. Bootstrap binaries: still need to download
   `bootstrap-aarch64.zip` on first use (Termux source ships the
   *installer*, not the binaries). Extract under
   `/data/data/com.codex/files/usr/`, then either
     - re-sign with Termux's signing key + use shared user id (so
       binaries' hardcoded `/data/data/com.termux/...` paths
       resolve), OR
     - ship a static `proot` and remap the prefix at exec time.
   Both are several days of work.
4. `pkg install golang` ~150 MB download — make it explicit
   "Install Go" rather than implicit on first run.

Open work:
- License audit: the bootstrap mixes Apache-2.0, BSD, GPLv3, and
  GPLv2 binaries. We must redistribute under each binary's license.
  Termux's own NOTICE file is the source of truth; we cite it in our
  NOTICE.
- Symlink fixup: Termux symlinks point at
  `/data/data/com.termux/files/usr/...`. Our prefix is
  `/data/data/com.codex/files/usr/...`. We rewrite via `proot` or by
  patching the bootstrap zip in-place at extract time.
- `pkg install golang` weighs ~150 MB. Either trigger it explicitly
  from a "Set up Go" button, or stream-install on first `Run` from
  the editor.
- Storage permission for `~/storage` shortcuts: skip in v1; users can
  still touch the workspace via our scoped path.

### Phase 3 — iSH on iOS

iSH (`github.com/ish-app/ish`, Apache 2.0) is a user-mode x86_64
emulator with a bundled minimal Alpine rootfs. Embedding it gets us
the same shell experience on iPhone:

1. Vendor the iSH C/Objective-C sources as a static framework.
2. Bundle the Alpine rootfs (`tar.gz`, ~5 MB compressed) inside the
   app target, extract on first launch.
3. Spawn `/bin/sh` (BusyBox) inside the emulator. PTY layer comes
   from iSH's existing termios shim.

App Store risk (guideline 2.5.2 — "downloaded code"): mitigated the
same way iSH itself does — the rootfs ships in the app bundle, and
`apk add` downloads "data" (per Apple's case-by-case interpretation).
We keep this in a separate iOS build flavor so a rejection only
costs the iOS Phase 3 surface, not the whole app.

## Consequences

- The "Terminal" tab on Android now behaves like a real shell out of
  the box. The user can `ls`, `cat`, `cd`, `echo`, `mkdir` without
  Termux.
- The "Run" button in the editor still goes through Termux IPC for
  `go run`, because Phase 1 doesn't have Go. Phase 2 will retarget
  it at the embedded prefix. Until then, the existing fallback
  + clear error message ("Termux required for `go`") is the UX.
- The closed-registry `DevTerminalSession` (ADR-0002) keeps working
  for tests and as a defensive fallback if `ProcessBuilder` is
  blocked by a future SELinux change.
- iOS users on Phase 1/2 builds see the existing
  `RemoteTerminalSession` (or fallback). iSH lands when Phase 3
  ships.

## Non-goals

- We are NOT shipping a Linux kernel. The system-call surface is
  whatever Android exposes to apps under their SELinux domain
  (Phase 1) or whatever Termux's bootstrap can run on top of bionic
  (Phase 2). No `ptrace`, no raw sockets, no `mount`.
- We are NOT building our own `pkg` manager. Phase 2 reuses Termux's
  apt repo + signing keys. If Termux's repos go offline we re-evaluate.
