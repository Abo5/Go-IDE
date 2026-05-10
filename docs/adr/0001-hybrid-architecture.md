# ADR-0001 — Hybrid Architecture: React Native UI + Swift Native Core + Cloud Go Services

- **Status:** Accepted
- **Date:** 2026-05-09
- **Deciders:** core team
- **Supersedes:** —
- **Related:** `MASTER_PLAN.md` §6, §7

## Context
We are building an iOS app that combines a Go IDE/Terminal with a Smart File
Actions / Workflow Engine and deep iOS system integration (Share Extension,
App Intents, Widgets, Spotlight). We considered four architectural options:
C-only, Swift-only, React Native–only, and a hybrid of all three.

Each option was scored across performance, developer velocity,
maintainability, UI quality, system integration, time-to-market, and future
scalability. Detailed comparison lives in `MASTER_PLAN.md` §6.

## Decision
Adopt a **hybrid architecture**:

- **React Native + TypeScript** for all in-app UI screens, navigation,
  theming, RTL, and UI-side state.
- **Swift** for the native Core (ActionRegistry, WorkflowEngine, file
  staging, OCR/PDF services) and for *all* iOS extensions (Share, Widgets,
  App Intents).
- **C** in one place only: the tree-sitter runtime + `tree-sitter-go`
  grammar, used via a Swift wrapper.
- **Go** for cloud services (gopls hosting, module resolver, build service).

The bridge between React Native and Swift goes through TurboModules (RN New
Architecture). All cross-target logic lives in a Swift Package called
`Core` so it can be linked into the main app and into every extension
without duplicating code.

## Consequences

### Positive
- Fast UI iteration via RN; clean native integration via Swift; no
  compromise on system features (Share/Intents/Widgets are inherently
  Swift-only).
- A single source of truth (`Core` SPM) for action manifests, capabilities,
  and audit — used by every extension.
- Cloud isolation of `gopls` and `go build` avoids App Store guideline 2.5.2
  (no on-device download/execution of arbitrary code).

### Negative / Trade-offs
- Two language ecosystems on-device (TS + Swift) double tooling and CI
  surface area.
- The RN ↔ Swift bridge is a known performance and bug surface; mitigated
  by TurboModules + keeping heavy work (OCR, PDF) on the Swift side.
- Cloud services add operational cost and a new failure mode (offline
  degradation must be designed for).

### Forbidden by this decision
- Bundling a Linux emulator (e.g., the iSH approach) — App Store risk and
  poor cost/benefit.
- Executing user-supplied Go code on-device.
- Treating React Native as the source of truth for action definitions or
  capabilities (must live in Swift `Core` so extensions can use them).

## Alternatives considered

| Option | Why rejected |
|---|---|
| **Swift-only** | Slower UI iteration; harder to evolve theming and screens quickly. Could be revisited if RN bridge becomes a chronic pain. |
| **RN-only** | Cannot ship Share Extension, Widgets, App Intents reliably without significant Swift code anyway. |
| **C-only** | Cannot build a polished iOS UI in C; not appropriate for application logic. |

## Follow-ups
- ADR-0002: cloud LSP architecture (gopls hosting, container model).
- ADR-0003: action signing and pack distribution (post-MVP).
- Track bridge performance with a synthetic test in CI per `MASTER_PLAN.md`
  §15.8.
