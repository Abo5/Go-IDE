# Security policy

If you've found a security issue in Codex, thank you for taking the time
to report it. Please follow the rules below so we can fix it responsibly.

## Reporting

**Do not** open a public GitHub issue, post on social media, or share the
details with the affected user community before we've had a chance to
patch.

Instead, email **`security@codex.app`** (placeholder — to be set up
before the first public release; until then, contact the project owner
privately). Include:

- A description of the vulnerability.
- Step-by-step reproduction (a minimal repo helps).
- Affected versions / commits.
- Your assessment of impact (e.g., "leaks workspace contents",
  "bypasses capability gate").
- Whether you'd like to be credited in the eventual advisory.

We'll acknowledge within **3 business days** and aim to ship a fix
within **30 days** for high-severity issues.

## Scope

In scope:

- Code in this repository (`src/`, `swift-packages/`,
  `cloud-services/`, `ios-bridge/`).
- The deployed cloud services — `module-resolver`, `build-service`,
  `lsp-service` — once they have public endpoints.
- The released iOS app once published.

Out of scope:

- Third-party packages we depend on (please report upstream first; if
  we're slow to upgrade, ping us).
- Stub handlers (`src/core/handlers/stubHandlers.ts`) — these are
  documented as not security-sensitive.
- Issues that require a jailbroken / rooted device.
- Self-inflicted exploits where a user voluntarily enables a remote
  cloud they don't control (the warning is in Settings).

## Particularly interested in

- **App Store guideline 2.5.2 violations** — anything that lets
  user-supplied code execute on-device. Capability bypasses fall
  here.
- **Workspace exfiltration** — any path that lets a third-party app
  read or write workspace contents without going through the Share
  Extension's "Stage and Defer" flow.
- **Audit log tampering** — anything that lets a caller hide their
  invocation from `ActionRegistry`'s audit sink.
- **Cloud LSP / build leaks** — sending or persisting workspace
  contents the user didn't approve.

## Hall of fame

Once we've shipped publicly, this section will list contributors who
disclosed issues responsibly (with their permission).
