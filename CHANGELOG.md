# Changelog

All notable changes to this project go here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html) once
v1.0.0 ships. Until then, every entry under "Unreleased" is best-effort
and the schema can change.

## [Unreleased]

### UI — WIRED-broadsheet redesign

After shipping the first device build, the user's two main complaints
were "where is the Terminal button?" and "this doesn't feel like a
developer tool". Both are addressed by a full visual redesign in the
WIRED-broadsheet idiom (paper-white canvas, single ink-blue accent,
2px hard borders, ALL-CAPS mono kickers, square corners, zero shadows
or gradients) plus a persistent bottom tab navigator that puts the
Terminal one tap away from every screen. Decision recorded in
`docs/adr/0007-wired-design.md`.

Round 2 also brought the legacy stack-pushed screens (Onboarding,
Activity, Workflows) and the global `theme/tokens.ts` itself into the
WIRED palette so any screen still reading `theme.colors.*` picks up
the new look without code changes. `radius.{sm,md,lg,pill}` now all
resolve to 0 — the system has square corners everywhere.

OnboardingScreen specifically was rewritten to be magazine-front-page
shaped (kicker → headline → deck) with copy aimed at developers
("Write Go on your phone", "A terminal in every tab", "Build, test,
vet — remote") instead of the legacy "Smart File Actions / Deep iOS
integration" pitches that didn't apply to the Android build. Page
indicator changed from round dots to a "PAGE 02 / 03" mono kicker.

WorkflowsScreen renamed in copy to "Pipelines" (matching the Projects
header tile), with mono UPPERCASE step counters and a `RUN →`
affordance.

ActivityScreen status indicator changed from a round 8-px coloured
dot to a 4×32-px ribbon (the WIRED section-ribbon move), filter chips
became 1-px hard-edged rectangles, the Export button got a 2-px
border, the search field is now monospace.

`HardButton` now ships with `accessibilityRole="button"` /
`accessibilityLabel` / `accessibilityState`, so screen readers and
test helpers (`findAllByProps({accessibilityRole: 'button'})`) keep
working with the new primitive — onboarding tests pass without
changing their assertions.

Concrete changes:

- New `@react-navigation/bottom-tabs`-backed `BottomTabs` shell with
  five fixed slots: **Projects · Editor · Terminal · Actions ·
  Settings**. Each tab shows a glyph + mono UPPERCASE label; the
  active tab gets a 2-px black ribbon underneath. Lives in
  `src/navigation/BottomTabs.tsx`.
- New design-token module `src/theme/wired.ts` (`wiredLight`,
  `wiredDark`, `wiredType`, `wiredSpace`, `wiredBorder`,
  `wiredFont`) plus reusable primitives in `src/components/wired/`:
  `Kicker`, `HardButton`, `Hairline`. The legacy
  `src/theme/tokens.ts` is kept for not-yet-migrated screens.
- `useThemeColors()` hook on the `ThemeContext` returns the WIRED
  palette tied to the current light/dark theme.
- HomeScreen rewritten to "Projects" with a 2-px ribbon, hero
  "Projects" headline, mono "GO IDE · SMART FILE ACTIONS · ON-DEVICE"
  subline, and a hairline-separated recent list with mono relative
  timestamps ("12 MIN AGO" / "JUST NOW" / "MAR 14").
- WorkspaceScreen rewritten with a monospace path crumb, hard-edged
  action bar (`+ File`, `+ Folder`, `$_ Term`, `⚡ Build`), and
  `[DIR] / [FILE]` mono tags instead of emoji. The accent blue is
  reserved for the Build CTA — the only paid-cloud action.
- EditorScreen rewritten:
  - Empty state when no file selected (the natural state when
    landing on the Editor tab) — points users to the Projects tab.
  - Mono path display with a `GO · MODIFIED` kicker pair.
  - **Toolbar `$_` Terminal button** — explicit redundancy on top of
    the bottom-tab access, kept because dev workflow muscle memory
    expects "edit code, jump to terminal" without a tab hop.
  - Status bar shows kickers separated by `·`: language, dirty
    state, symbol count, error count, optional LSP state.
  - Outline panel uses mono UPPERCASE kind tags (`PKG`, `FN`, `MTH`,
    `ST`, `IFACE`) instead of emoji.
- ActionsScreen redesigned: hairline-separated section list, mono
  search input with hard border, `[PDF]` / `[IMG]` / `[DEV]` style
  category tags (replacing the legacy coloured letter badges).
- TerminalScreen polished: header kicker shows "TERMINAL · <project>",
  hairline rules above and below the input strip, the `↵ RUN` button
  is now a 2-px outlined hard button instead of a rounded blue pill.
- ActionRunScreen restyled: section dividers via 1-px ink borders
  instead of rounded white cards, square inputs, hard-edged enum
  chips with mono UPPERCASE labels, the Run CTA filled in the
  single accent blue.
- OnboardingScreen now `dispatch(reset({routes: [Main]}))` after
  finishing — the prior `initialRouteName` trick only ran on mount,
  so finishing onboarding silently left the user stranded.

User-facing copy renamed for developer mental models. Internal API
names kept (`WorkspaceStore`, `WorkflowEngine`) so persisted JSON and
test fixtures stay valid. See ADR-0007 for the full table.

### Build / packaging

The first end-to-end Android build on a Linux host (Raspberry Pi 5,
Huawei LYA-L29 target) hit a long list of toolchain gotchas. All ten
fixes that produced a 100% successful, offline-runnable debug APK are
captured in `docs/TROUBLESHOOTING.md` → "Building a 100% offline debug
APK on Linux/Pi". The headline changes:

- `node_modules/@react-native/gradle-plugin/build.gradle.kts` patched
  with `-Xskip-metadata-version-check` (Kotlin 1.7 ↔ 1.9 mismatch).
  Re-applied automatically would be ideal; for now CI documents the
  patch.
- `android/build.gradle`: `ndkVersion` bumped to `27.1.12297006`,
  `minSdkVersion` to 26 (so adaptive-icon XML alone covers all
  supported devices, no PNG mipmaps required), and a top-level
  `allprojects.afterEvaluate` block forces JVM target 11 + enables
  `buildFeatures.buildConfig` for every Android subproject (RN
  community libs ship without it and AGP 8 fails closed).
- `react-native-screens` pinned to `~3.29.0`. The `^3.27.0` spec was
  resolving to 3.37.0 which requires RN 0.74's `BaseReactPackage`.
- `MainApplication.kt` / `MainActivity.kt` rolled back from RN-0.74-only
  classes (`DefaultReactNativeHost`,
  `DefaultReactActivityDelegate`, `DefaultNewArchitectureEntryPoint`)
  to the 0.72 idiom.
- `OcrHandler.kt` simplified to Latin-only — Google does not publish
  `text-recognition-arabic` (the script-specific family covers
  Latin/Chinese/Devanagari/Japanese/Korean only). Arabic OCR is a
  post-MVP item; the language-tag → script table is preserved in
  `OcrScriptDetectionTest` for when we re-add it.
- Placeholder launcher icons added: `mipmap-anydpi-v26/ic_launcher{,_round}.xml`
  + `drawable/ic_launcher_foreground.xml` + `values/colors.xml`.
- Generated `android/app/debug.keystore` (untracked; create with
  `keytool` per ANDROID_BRING_UP.md).
- Documented self-contained APK packaging via `react-native bundle`
  into `assets/`. Without this the debug APK fails on
  `Unable to load script` whenever Metro isn't reachable.

End result: a 193 MB universal-arm64 APK that installs and runs offline
on Android 8+ devices. Verified on Huawei Mate 20 Pro (LYA-L29, API 29,
arm64-v8a) — the Editor screen renders, the on-device `RegexGoParser`
produces the correct outline, and the launcher shows the adaptive
icon. Total fresh-build time on a Pi 5: ~25 min (cold), ~2.5 min
(cache warm).

### Added
- WorkManager-backed cloud build for Android. Long-running builds now
  run inside `CloudBuildWorker` (a `CoroutineWorker` that promotes
  itself to a foreground service via a `dataSync` notification), so a
  multi-minute `go build` survives the user backgrounding the app.
  JS layer talks to it through `enqueueNativeCloudBuild` /
  `runNativeCloudBuild` / `subscribeNativeCloudBuild` (`src/native/cloudBuild.ts`).
  Required permissions added to AndroidManifest.xml:
  `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_DATA_SYNC`,
  `POST_NOTIFICATIONS`. `androidx.work:work-runtime-ktx:2.9.0` added.
- Editor outline tap-to-jump now actually moves the caret. Replaces the
  Alert placeholder with a controlled `selection` on `TextInput` and a
  ref-based `.focus()`. New `clampOffset` helper keeps the selection
  in-range when the buffer was edited since the last parse.
- License: adopted Apache 2.0 (was `TBD`). See `LICENSE`, `NOTICE`,
  and `docs/adr/0006-license-apache-2.md` for the decision rationale.
- Android home-screen widget is now wired bidirectionally: the Kotlin
  `RecentWorkspaceWidget` reads from SharedPreferences, and a new
  `CodexWidgetNative` bridge + `useWidgetSync` hook + `WidgetSyncBridge`
  component keep that storage in sync with the active workspace from
  the JS layer (no-op on iOS).
- Snapshot binary upload integration test that exercises the full loop
  (build → register → upload → re-register → run) against the real Go
  `build-service`, plus a 9 MiB oversize guard test for the upload cap.
- iOS bring-up checklist (`docs/IOS_BRING_UP.md`).
- GitHub Actions CI: typecheck, lint (advisory), Jest, Go tests + vet,
  cloud integration tests, and a disabled macOS swift-build job ready
  to flip on once an Xcode setup exists.
- Workflow registry and two bundled workflows
  (`scan_to_searchable_pdf`, `extract_and_save_text`).
- WorkflowsScreen with one button per registered workflow.
- Cloud LSP server (Go skeleton) — JSON-RPC over WebSocket, replies to
  initialize/completion, pushes diagnostics for documents containing
  `TODO`. Wired into `CloudLSPClient` integration tests.
- Snapshot manifest endpoint on the build service. The TS
  `WorkspaceSnapshotter` builds a deterministic FNV-1a64 manifest from
  a workspace; `BuildClient.registerSnapshot()` returns a snapshot key
  that `CloudBuildHandler` now passes to `/v1/build`.
- `useCloudHealth` hook + Settings cloud status badge.
- AsyncStorage adapter wired in App.tsx (with MemoryKVStore fallback
  on platforms without the package).
- Onboarding screen + first-launch detection via `AppSettings.onboarded`.
- ErrorBoundary at the app root + console logging.
- Activity export: audit log → JSON envelope via RN Share.
- ADR-0001 … ADR-0004 (architecture, no-emulator, TerminalKit,
  regex-then-tree-sitter editor parsing).
- TS-side core: ActionRegistry, WorkflowEngine, manifests, RegexGoParser,
  TextModel, EditorState, RemoteTerminalSession, DevTerminalSession,
  ShareImport flow, deep-link router.
- Swift packages (sources, not yet built): Core, TerminalKit, EditorKit
  with ~80 XCTest cases authored.
- iOS bridge sources (`ios-bridge/`): CodexTerminal, CodexActions,
  CodexFiles modules ready to wire into the eventual Xcode target.
- Theme system (light/dark) + i18n (en/ar) + RTL aware.
- 3 Go cloud services with stub resolvers + integration tests.

### Notes
- No iOS Xcode project yet — see `docs/IOS_BRING_UP.md`.
- gomobile-bind for `gofmt` is planned but not implemented.
- tree-sitter integration is deferred per ADR-0004.
