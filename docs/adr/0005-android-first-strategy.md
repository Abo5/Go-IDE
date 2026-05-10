# ADR-0005 — Android-first delivery, iOS deferred

- **Status:** Accepted
- **Date:** 2026-05-09
- **Supersedes:** none. Builds on ADR-0001 (hybrid architecture).
- **Related:** `MASTER_PLAN.md` §13 (Development Plan), `docs/IOS_BRING_UP.md`.

## Context

The original `MASTER_PLAN.md` targets iOS first, with Android explicitly
out of scope for v1. Since then:

- Most TS / React Native code is platform-agnostic and already runs on
  both platforms unchanged (147 TS files; 195 unit tests; 86% line
  coverage).
- iOS bring-up requires macOS + Xcode + an Apple Developer account
  before *any* native code can be compiled or tested.
- The current development environment is Linux. Android tooling
  (JDK 21, Android SDK with API levels 33/34/36, NDK, adb) is already
  installed. Apps can be built, signed (debug), and tested locally
  without crossing a hardware boundary.
- Time-to-first-running-app: weeks for iOS (procurement + setup),
  days for Android.

## Decision

Ship **Android first**. Defer iOS until the Android app is in TestFlight-
equivalent (Play Store internal testing) shape.

### What this means concretely

- All Linux-buildable work continues unchanged: TS / RN code, Go cloud
  services, JSON manifests, workflows, integration tests, CI.
- The empty `ios/` directory and `swift-packages/`, `ios-bridge/`
  contents stay in the repo as **"ready when needed"** — they are
  validated by review, not by compile, until macOS appears.
- A new `android/` project is scaffolded with three Kotlin native
  modules mirroring `ios-bridge/` (terminal, actions, files) so the
  same TS bridge interfaces work on both platforms.
- Native action handlers are re-implemented in Kotlin against Android
  APIs:
  - `image_to_pdf` → `android.graphics.pdf.PdfDocument`
  - `ocr_text` → ML Kit on-device Text Recognition
  - `save_to_workspace` → `Context.filesDir` + Java `File`
- Share Extension is replaced by an `IncomingShareRouter` that consumes
  `ACTION_SEND` / `ACTION_SEND_MULTIPLE` intents and emits a
  `codex.shareReceived` event the JS layer subscribes to.
- App Intents become Android shortcuts/App Actions (post-MVP) and are
  not wired in the first Android release.
- Widgets become Android App Widgets (post-MVP).

### What stays identical between iOS and Android

- The `CodexTerminalNative`, `CodexActionsNative`, `CodexFilesNative`
  bridge contracts (`src/native/types.ts`).
- Action manifest shape and capability whitelist.
- Workflow JSON shape and engine.
- Cloud service wire formats.
- Settings / theme / i18n / onboarding JS code.

## Consequences

### Positive
- Time-to-first-build collapses from weeks to a single `npx react-native
  run-android` invocation once Gradle deps are pulled.
- A working Android app pressure-tests the architecture (action
  registry, snapshot upload, LSP client, etc.) in a real runtime
  before iOS is wired.
- Play Store review is faster and more forgiving than Apple's App
  Review for the kinds of "developer tool" features Codex ships.

### Negative
- The Apple-only constraints that shaped early architecture (App
  Store Guideline 2.5.2, capability whitelist, manifest-only handler
  registration) are now applied to a platform that doesn't strictly
  require them. We keep the constraints anyway — they're good
  hygiene and they prevent drift when iOS finally ships.
- ML Kit on-device OCR covers Latin out of the box; Arabic / CJK need
  add-on ML Kit modules. We wire those in a follow-up.
- Two App Store dances eventually instead of one — but we trade
  *delivery now* for *more work later*, which is the right way around.

### What does **not** change because of this ADR
- ADR-0002 (no Linux emulator). Same posture on Android.
- Capability whitelist enforcement.
- "Manifests JSON, handlers compiled" rule.

## Alternatives considered

| Option | Why rejected |
|---|---|
| **Wait for macOS before shipping anything** | Indefinite blocker. Most of the work is already done in TS, so we're effectively idle waiting on hardware. |
| **Ship a web demo first** | RN web is feasible but the entire share-sheet / file-pipeline value prop disappears. Web is a bad shape for what Codex does. |
| **Skip Android, build Linux desktop with Electron** | Would require a third native runtime; doesn't move us closer to the iOS goal. |

## Migration plan back to iOS-first

When macOS is available:

1. Run `docs/IOS_BRING_UP.md` end-to-end. Nothing in this ADR blocks it.
2. Reuse the same TS / RN / Go / JSON code — it's untouched.
3. Wire `ios-bridge/*` into the generated Xcode project.
4. Run the existing Swift tests in `swift-packages/*/Tests/`.
5. Both apps share `CHANGELOG.md`, `MASTER_PLAN.md`, and (eventually)
   feature flags so the release cadences can diverge as needed.
