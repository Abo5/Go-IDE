# Changelog

All notable changes to this project go here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html) once
v1.0.0 ships. Until then, every entry under "Unreleased" is best-effort
and the schema can change.

## [Unreleased]

### On-device LSP engine extracted to a library package

The pure Go-analysis logic (diagnostics, hover, completion, definition,
formatting) moved out of the WebSocket server's `package main` into a
standalone `cloud-services/lsp-service/engine` package, exporting
`ComputeDiagnostics`, `RealHover`, `RealCompletion`, `RealDefinition`,
`FormatDocument`. The server now imports the engine; its handlers are thin
JSON-RPC adapters. Nothing about the logic changed — it was already built on
the Go stdlib front-end (`go/parser`, `go/types`, `go/format`) with no gopls,
no network, no spawn, no on-disk workspace — but `gomobile bind` cannot bind
`package main`, so this split is the prerequisite for running the same engine
**on-device** (the IDE's actual target) rather than as a service. Unit tests
for the pure functions live in the engine package; the server keeps the
end-to-end `dispatch` integration tests.

### On-device download of GitHub libraries + module-aware type checking

The IDE can now **download a Go library from GitHub and use it** entirely
on-device — no cloud backend of ours, and no `go` toolchain on the device.

`engine.ModuleCache` (`engine/modules.go`) fetches a module over the public
**module-proxy protocol** (`https://proxy.golang.org/<mod>/@v/<ver>.zip`, the
same one `go get` uses, which mirrors GitHub and every VCS host behind plain
HTTPS), and extracts it into an on-device cache laid out like the Go module
cache (`<root>/<module>@<version>/`). It is pure Go (`net/http` +
`archive/zip`), so it is gomobile-bindable. Safety: proxy path/version
escaping (`!`-encoding for uppercase, case-safe on iOS/macOS), a 256 MiB
download cap, and zip-slip rejection on extraction.

`engine.UseModules(cacheRoot, mods)` then points the type checker at that
cache via a new **module-aware importer** (`engine/importer.go`): for an
import path belonging to an installed module it parses and type-checks the
package straight from the cached source (recursively, for transitive deps);
everything else delegates to the shared stdlib source importer. With no
modules installed it is a transparent pass-through, so default behaviour is
unchanged. The upshot: once a library is downloaded, **diagnostics, hover,
completion, and go-to-definition understand its symbols** exactly as they do
the standard library — verified end-to-end (download a fake module from an
in-process proxy → clean diagnostics on correct use, a real `undefined` type
error on a missing member, and completion listing the module's exported
funcs/consts with their real signatures).

### Cloud LSP — document formatting (gofmt)

The cloud LSP service now implements `textDocument/formatting`, running the
canonical Go formatter over the open document. This is the same
`go/format.Source` front-end the `gofmt` tool uses: it re-prints the file in
canonical layout (tabs, aligned fields, spacing) and needs no type
information, importer, or workspace — so it is the most robust feature here,
depending only on the file *parsing*.

`formatDocument` returns the change as a single whole-document LSP
`TextEdit` (range `(0,0)` → end-of-buffer, `newText` = the formatted
source). An already-canonical file returns **no edits** (a client no-op
rather than a redundant full replace). A file with syntax errors cannot be
formatted — gofmt refuses — so the handler replies with an empty edit list
and the buffer is left untouched, exactly as other LSP servers behave.
`initialize` now advertises `documentFormattingProvider: true`.

New code lives in `cloud-services/lsp-service/format.go` (`formatDocument`,
`wholeDocumentRange`). Six new tests in `format_test.go` cover the reindent
edit, the already-canonical no-op, the syntax-error miss, the
whole-document range math, an end-to-end `dispatch` round-trip, and the
unknown-document empty-list path.

### Cloud LSP — go-to-definition

The TypeScript client already called `textDocument/definition`
(`lspClient.ts`), but the Go server had **no handler** — the request fell
through to the default case and the editor never got a jump target. It is
now implemented with the **Go type checker**.

`realDefinition` resolves the identifier under the cursor to its
`types.Object` and returns the LSP `Location` of the object's declaration:
the `uri` of the open document plus a `range` spanning the declared name.
Works for any symbol declared in the open file — locals, parameters,
package-level functions/types/vars/consts — and from any reference to it.
The cursor sitting on the declaration itself resolves to itself.

Symbols declared in an **imported package** (stdlib, third-party) resolve
to a real object, but its source lives in a file the service never read (the
importer is type-only, with no on-disk workspace), so no in-document
`Location` can be produced — the handler returns `null` rather than a bogus
position. Real definition only runs on a cleanly-parsing file (positions
from a broken AST are unreliable). `initialize` now advertises
`definitionProvider: true`.

New code lives in `cloud-services/lsp-service/definition.go`, reusing
`identAt`/`indexFromLineCol` from hover, the shared source importer, and
`typeCheckMu`. Eight new tests in `definition_test.go` cover local-variable
and package-level-func jumps, the cursor-on-declaration case, the stdlib
miss, whitespace/syntax-error misses, an end-to-end `dispatch` round-trip,
and the new `initialize` capability. The TypeScript client is unchanged
(it already parsed the standard LSP `Location` / `Location[]` shape).

### Cloud LSP — real context-aware completion

`textDocument/completion` was a fixed list of 8 Go keywords returned for
every request regardless of cursor context. It now produces **real,
position-aware** completions resolved with the **Go type checker**, in two
modes:

- **Selector** (`recv.partial`) — the members reachable through the value or
  package to the left of the dot: an imported package's exported
  declarations (e.g. `fmt.Pr` → `Print`/`Printf`/`Println` with their real
  signatures), or a value/type's fields and full method set (value- and
  pointer-receiver methods both included). Unexported members are offered
  only inside the user's own package.
- **Scope** (a bare partial identifier) — everything visible at the cursor:
  locals, parameters, package-level declarations, imported package names,
  and the predeclared universe (`int`, `true`, `nil`, builtins, …), plus Go
  keywords, with inner scopes shadowing outer ones.

Genuinely-incomplete source is handled: `fmt.` does not parse, so a dummy
identifier (`CODEXCOMPLETE`) is spliced in at the cursor to make the file
type-check, and the receiver is resolved BY NAME through the scope rather
than through the broken selector AST. The dummy never leaks back as a
candidate. Results are prefix-filtered (case-insensitive), capped at 200,
carry the right LSP `CompletionItemKind` (method/function/field/variable/
constant/class/module/keyword) and a `detail` type/signature, and are
flagged `isIncomplete` so the client re-queries as the user types.

New code lives in `cloud-services/lsp-service/completion.go` (`realCompletion`
and helpers, reusing the shared source importer + `typeCheckMu` from the
diagnostics/hover work). `handleCompletion` tries it first and falls back to
the canned keyword list when nothing resolves (unknown document, malformed
params, or a dot after a non-identifier). Six new tests in
`completion_test.go` cover imported-package selectors, the incomplete-`fmt.`
dummy-splice path, struct field/method listing with correct kinds, scope
completion with locals + keywords + prefix filtering, the non-identifier
miss, and an end-to-end `dispatch` round-trip. The TypeScript client is
unchanged (standard LSP CompletionList shape).

### Cloud LSP — real type-checker hover

`textDocument/hover` was a canned map of 8 hard-coded identifiers
(`fmt.Println`, `make`, `len`, …) with prose descriptions. It now resolves
the identifier under the cursor with the **Go type checker** and returns
its real kind + type/signature, plus the declaration's doc comment when the
symbol is declared in the open file. Works for any resolvable identifier —
locals, parameters, package-level declarations, imported stdlib members,
builtins — not just the 8 canned names. Example: hovering `Println` now
returns ``func fmt.Println(a ...any) (n int, err error)`` with the
identifier's exact range, derived live from `go/types` rather than a string
literal.

New code lives in `cloud-services/lsp-service/hover.go` (`realHover`,
reusing the shared source importer + `typeCheckMu` from the diagnostics
work). `handleHover` tries it first and only falls back to the canned map
for keywords (`package`/`import`/`func`), which are not identifiers and so
carry no type object. Real hover only runs on a cleanly-parsing file
(objects from a broken AST are unreliable). Eight new tests in
`hover_test.go` cover local-variable type, stdlib-func signature, doc-comment
inclusion, whitespace/keyword/syntax-error misses, the `indexFromLineCol`
position mapping, and an end-to-end `dispatch` round-trip; verified live
against a running container too. The TypeScript client is unchanged
(standard LSP Hover shape, now also carrying an optional `range`).

### Cloud LSP — real Go diagnostics

The cloud LSP service (`cloud-services/lsp-service`) previously published
*synthetic* diagnostics: it scanned the document for the literal token
`TODO` and emitted one Information marker so the integration tests had
something to assert. It never looked at whether the Go was actually
valid.

It now publishes **real** diagnostics. Every `.go` document is parsed
in-memory with the Go standard-library front-end (`go/parser`,
`go/scanner`, `go/token`), and every syntax error the compiler would
report is surfaced as an LSP Error diagnostic at its exact 0-based
position. `parser.AllErrors` is set so the editor sees *all* problems at
once rather than the parser's default first-ten. This needs no external
process, no network, and no on-disk workspace — so it runs wherever the
service runs and is fully unit-tested.

Comment markers were kept and broadened: `TODO` **and** `FIXME`
occurrences still surface as Information diagnostics (every occurrence,
not just the first), under a dedicated `codex-markers` source so clients
can filter them apart from the `codex-go` syntax errors.

New code lives in `cloud-services/lsp-service/diagnostics.go`; the old
inline `makeDiagnosticsPush` TODO-scan was removed. The TypeScript
`lspClient.ts` needed no changes — it forwards standard LSP
`publishDiagnostics` params verbatim.

**Type checking (`go/types`).** When a document parses cleanly it is now
also type-checked, surfacing the same errors `go build` would print —
undefined names, type mismatches, unused imports/variables — under a
distinct `codex-go-types` source. Hard errors map to Error severity, the
checker's "soft" errors (unused import/var) to Warning. Imports resolve
via go/types' *source* importer, so the standard library type-checks with
no precompiled archives; the importer is shared and warmed once (first
stdlib import ~1.5s, steady-state ~5ms per change, measured). Type errors
that are import-*resolution* failures are dropped (environment problem,
not a user bug) so a misconfigured server degrades gracefully instead of
red-squiggling every `import`. Syntax errors short-circuit type checking
(go/types on a broken AST is noise). Single-file caveat: only the open
document is checked, so a file belonging to a multi-file package may show
false "undefined" errors for sibling-file symbols — exact for the app's
primary single-file `package main` use case.

Because the source importer reads `$GOROOT/src` at runtime, the
lsp-service Docker runtime image changed from bare `alpine:3.20` to
`golang:1.22-alpine` (which ships GOROOT/src). Verified end-to-end against
a running container: a doc with a type mismatch + unused import comes back
with two real `codex-go-types` diagnostics and no "could not import".

Tests: `diagnostics_test.go` now carries 19 Go tests — clean files,
syntax-error reporting and 0-based positioning, the non-`.go` skip path,
marker + syntax coexistence, the `AllErrors` (>10) path, an end-to-end
`didOpen` round-trip, plus undefined-name / type-mismatch /
unused-import-soft-warning / valid-stdlib-program / syntax-skips-typecheck
cases. The pre-existing five tests still pass unchanged. Full `gopls`-backed
completion/hover and multi-file packages remain the next step.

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
