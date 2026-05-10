# Codex

Go IDE + Smart File Actions + deep iOS integration — for iPhone.

> **Status:** Phase 2 (Prototype). **Android is the active delivery target**
> — see [ADR-0005](./docs/adr/0005-android-first-strategy.md). iOS is deferred
> until macOS hardware is available; the iOS skeleton (`ios/`, `ios-bridge/`,
> `swift-packages/`) stays in-tree and ready.
>
> Active bring-up: [`docs/ANDROID_BRING_UP.md`](./docs/ANDROID_BRING_UP.md).
> iOS recipe (paused): [`docs/IOS_BRING_UP.md`](./docs/IOS_BRING_UP.md).
>
> See [`MASTER_PLAN.md`](./MASTER_PLAN.md) for the full product + engineering
> plan, and [`docs/DEVELOPMENT.md`](./docs/DEVELOPMENT.md) for day-to-day workflow.

## What is this?

A focused iPhone app combining three things that usually ship as separate apps:

1. **Go IDE** — editor (tree-sitter–style highlighting via `RegexGoParser`,
   tree-sitter integration is ADR-0004 follow-up), workspace manager,
   `gofmt` on-device (planned via gomobile), cloud-backed `gopls`
   autocomplete, and cloud `go build / test / vet`.
2. **Smart File Actions / Workflow Engine** — receive a file from the iOS
   share sheet, pick an action (Image→PDF, OCR, Save to Workspace, Cloud
   Build, …), chain actions into linear workflows.
3. **Deep iOS integration** — Share Extension, App Intents, Widgets,
   Spotlight, deep-link routing — all funnelled through one shared
   `ActionRegistry`.

This is **not** a Linux emulator (see ADR-0002). The terminal is a closed,
audited command runner with a small whitelist of commands.

## Phase status (honest)

| Area | % | Notes |
|---|---|---|
| Architecture / ADRs | 95% | All major decisions documented |
| TS / RN core | 80% | UI shells, registry, workflow engine, LSP/Build clients, ErrorBoundary |
| Swift sources (Core / TerminalKit / EditorKit) | 70% | Written, **never built** (needs macOS) |
| iOS native handlers (PDFKit/Vision/UIGraphics) | 5% | Stub handlers in TS only |
| iOS Xcode project | 0% | `ios/` is empty; see `docs/IOS_BRING_UP.md` |
| Cloud services (Go) | 60% | Module resolver, build service, **and** LSP server stubs all running |
| Tests | — | **138 jest** + **~25 Go** + 80 XCTest written / 0 run |
| App Store prep | 0% | Privacy manifest, screenshots, review notes pending |

Overall **~30 % of MVP**. Most of the remaining work is iOS-only and
needs a macOS machine + Apple Developer account.

## Repository layout

```
codex/
├── MASTER_PLAN.md              Engineering + product master plan (20 sections)
├── README.md                   This file
├── docs/
│   ├── DEVELOPMENT.md          Local dev quick reference
│   ├── IOS_BRING_UP.md         Step-by-step macOS bring-up
│   └── adr/                    Architecture Decision Records (4 so far)
│
├── src/                        React Native + TypeScript
│   ├── App.tsx                 Provider stack + navigation
│   ├── core/                   ActionRegistry, WorkflowEngine, manifests
│   ├── editor/                 RegexGoParser, LSP hooks
│   ├── terminal/               DevTerminalSession + RemoteTerminalSession
│   ├── workspace/              Workspace store + KV persistence
│   ├── settings/               Settings store + context
│   ├── theme/                  light/dark tokens + provider
│   ├── i18n/                   en/ar resources + provider
│   ├── share/                  Deep link router + shared file resolver
│   ├── cloud/                  HTTP client, Build/Resolver/LSP clients
│   ├── native/                 TurboModule TS bridge (production)
│   ├── components/             Reusable UI (ActionListItem, ErrorBoundary, …)
│   ├── screens/                Home, Workspace, Editor, Terminal, Actions,
│   │                            ActionRun, Activity, Settings, ShareImport,
│   │                            Onboarding
│   └── store/                  Redux slices (UI-side state only)
│
├── swift-packages/
│   ├── Core/                   Manifests, Capability, FilePointer, Logger,
│   │                            ActionRegistry (actor), WorkflowEngine
│   ├── TerminalKit/            Lexer, Parser, CommandRegistry, Session,
│   │                            VFS, builtins (pwd/echo/ls/cat)
│   └── EditorKit/              SourceRange, Highlight, OutlineSymbol,
│                                RegexGoParser, TextModel, EditorState
│
├── ios-bridge/                 Swift / Obj-C TurboModule sources, ready to
│                                drop into the Xcode target (see IOS_BRING_UP.md)
│   ├── CodexTerminal/
│   ├── CodexActions/
│   └── CodexFiles/
│
├── cloud-services/             Go backend (separate runtime)
│   ├── go.work
│   ├── shared/                 Shared request/response types
│   ├── module-resolver/        POST /v1/modules/resolve
│   ├── build-service/          POST /v1/build (build/test/vet allow-listed)
│   └── lsp-service/            ws://…/v1/lsp — JSON-RPC LSP stub (gopls TBD)
│
├── ios/                        Xcode project (to be initialized on macOS)
└── android/                    Deferred — not in v1
```

## Quick start (Linux dev)

```bash
# 1. Install JS deps
npm install

# 2. TypeScript typecheck (must be clean)
npm run type-check

# 3. Unit tests
npm test
# -> 138 tests, ~25 suites

# 4. Cloud services (Go)
( cd cloud-services/module-resolver && go test ./... )
( cd cloud-services/build-service   && go test ./... )
( cd cloud-services/lsp-service     && go test ./... )

# 5. Run a cloud service locally
( cd cloud-services/lsp-service && go run . )   # ws://localhost:8082/v1/lsp

# 6. Integration tests (TS clients ↔ real Go servers)
npm run test:integration
```

## Quick start (macOS dev — iOS targets)

See [`docs/IOS_BRING_UP.md`](./docs/IOS_BRING_UP.md) for the full step-by-
step. Short version:

```bash
# 1. Generate ios/ from the RN template (see IOS_BRING_UP step 1)
# 2. cd ios && pod install
# 3. Open ios/Codex.xcworkspace, add SPM packages + ios-bridge sources
# 4. npm run ios
```

Swift Package tests (once macOS is set up):

```bash
( cd swift-packages/Core         && swift test )
( cd swift-packages/TerminalKit  && swift test )
( cd swift-packages/EditorKit    && swift test )
```

## Architecture in one paragraph

UI screens are React Native + TypeScript. Action handlers, the file
pipeline, the terminal core (TerminalKit), the editor parsers (EditorKit),
OCR (Vision), PDF (PDFKit), and **all iOS extensions** are Swift. The
Swift `Core` package — manifests, capabilities, audit — is linked into
the main app *and* every extension so business logic never forks. Heavy
Go tooling (`gopls`, `go build`, `go mod download`) runs in cloud
services; the iOS app talks to them over HTTPS / WebSocket. Settings,
theme, locale, and onboarding state persist via a `KVStore` abstraction
that uses `AsyncStorage` in production and an in-memory store in tests.

## ADRs

| #    | Title                                              | Status   |
|------|----------------------------------------------------|----------|
| 0001 | Hybrid Architecture: RN UI + Swift Core + Go Cloud | Accepted |
| 0002 | No Linux Emulator: Custom Command Runner Instead   | Accepted |
| 0003 | TerminalKit as a Separate Swift Package            | Accepted |
| 0004 | Editor Parser: Regex Now, Tree-sitter Later        | Accepted |

## Contributing

- New architectural decisions go through an ADR (`docs/adr/000N-title.md`).
- Every action manifest has a unit test that exercises its capability set.
- No code-execution path may be added without an explicit capability
  whitelist entry (App Store guideline 2.5.2).
- TypeScript must `npm run type-check` clean. Jest must be green. Go
  services must `go vet ./...` clean.

## License

GNU General Public License v3.0 or later (GPL-3.0-or-later). See
[`LICENSE`](LICENSE) for the full text and [`NOTICE`](NOTICE) for the
list of vendored / third-party components.

Codex was originally Apache 2.0; the license changed to GPL-3.0 in
May 2026 when the project vendored
[`termux/termux-app`](https://github.com/termux/termux-app) under
`vendor/termux-app/` to ship a real shell environment without
relying on the Termux app being installed separately. The prior
Apache text is archived at `LICENSE.apache.bak`.

Decision history: [`docs/adr/0006-license-apache-2.md`](docs/adr/0006-license-apache-2.md)
(superseded) and [`docs/adr/0008-embedded-shell.md`](docs/adr/0008-embedded-shell.md).

# Go-IDE
