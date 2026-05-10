# iOS Bring-Up Checklist

The repo currently has no Xcode project — `ios/` is intentionally empty
because all the iOS-side work needs macOS to validate. This document is
the step-by-step recipe for the engineer who picks it up there.

> **Owner:** TBD. Update the "Last verified" line whenever a step is
> re-run on a fresh machine.
>
> **Last verified:** never (Linux-only codebase as of writing).

---

## 0. Prerequisites

| Tool | Required version | Verify |
|---|---|---|
| Xcode | 15.0+ | `xcodebuild -version` |
| Node | 16+ (we use 22 in dev) | `node -v` |
| CocoaPods | 1.14+ | `pod --version` |
| Apple Developer account | active | provision a Team ID |
| iOS Simulator | iOS 16.0+ | included with Xcode |

```bash
# Once per machine:
sudo gem install cocoapods
brew install watchman   # optional but recommended
```

---

## 1. Create the iOS Xcode project

The repo's `ios/` directory is empty. Generate a fresh React Native iOS
target into it without touching any other project files:

```bash
cd /path/to/codex
# Use the RN community template at the version we ship in package.json
# (currently 0.72.6). Run from a sibling temp directory and copy the
# generated ios/ folder over — DO NOT let the template overwrite our
# package.json, src/, or babel.config.js.
npx @react-native-community/cli@0.72 init CodexBootstrap --version 0.72.6 \
  --skip-install --skip-git-init
cp -R CodexBootstrap/ios/. ios/
rm -rf CodexBootstrap

# Adjust ios/Podfile bundle identifier and product name to "Codex".
# Replace `app.json` displayName references if they drift.
```

**Validation:**
```bash
cd ios && pod install && cd ..
npm run ios
```
The Codex bundle should boot and show the `Onboarding` screen.

---

## 2. Link the local Swift Packages

We have three SPM packages in `swift-packages/`:

- `Core` — manifests, capabilities, Action/Workflow registry
- `TerminalKit` — lexer/parser/CommandRegistry/Session/VFS
- `EditorKit` — RegexGoParser, TextModel, EditorState, future tree-sitter wrapper

In Xcode:

1. Open `ios/Codex.xcworkspace`.
2. **File → Add Package Dependencies → Add Local…**
3. Add each of `swift-packages/Core`, `swift-packages/TerminalKit`,
   `swift-packages/EditorKit`. Attach to the **Codex** app target.
4. Build (`⌘B`). Should compile cleanly. If it fails:
   - Check Swift version: packages require swift-tools-version 5.9.
   - Check iOS deployment target ≥ 16.0 on the app target.

Run package tests from the command line:
```bash
cd swift-packages/Core && swift test
cd ../TerminalKit && swift test
cd ../EditorKit && swift test
```
All three should be green (~80 XCTest cases written but never run on
macOS yet — expect a few easy fixes in real test runs).

---

## 3. Add the bridge sources to the Codex target

`ios-bridge/` contains Swift + Objective-C bridge files for each native
module. Add them to the iOS app target:

1. Right-click on the project in Xcode → **Add Files to "Codex"…**
2. Select `ios-bridge/CodexTerminal/`, `ios-bridge/CodexActions/`,
   `ios-bridge/CodexFiles/` (recursive).
3. Make sure each `.swift` and `.m` file has the **Codex** target
   checkbox enabled.
4. Xcode auto-creates `Codex-Bridging-Header.h` on first Swift+ObjC mix.
   Keep it; do not commit it to the repo (it's per-project).
5. Build (`⌘B`). Verify in the JS console:
   ```js
   import {NativeModules} from 'react-native';
   console.log(Object.keys(NativeModules).filter(k => k.startsWith('Codex')));
   // Expected: ['CodexTerminalNative', 'CodexActionsNative', 'CodexFilesNative']
   ```

**Watch out for:**
- The Swift modules import `Core` and `TerminalKit`. If Xcode can't find
  them, re-check Step 2.
- New Architecture (Bridgeless): if enabled, replace
  `RCT_EXTERN_MODULE` with TurboModule codegen. The bridge is written in
  the legacy style for v1; migration is a follow-up.

---

## 4. Set up the App Group

The Share Extension and the main app share files via an App Group.

1. **Signing & Capabilities → + Capability → App Groups** on the Codex
   target.
2. Add `group.com.codex.app` (must match
   `ios-bridge/CodexFiles/CodexFilesModule.swift` line where `groupID` is
   defined).
3. Repeat for every extension target you add later (Share, Widget, Intents).
4. Provisioning profiles must include the App Group entitlement — Apple
   regenerates them automatically when you add the capability in Xcode.

---

## 5. Add the Share Extension target

Once the main app boots, add Share Extension support:

1. **File → New → Target → Share Extension**. Name: `CodexShare`.
2. Replace the generated `ShareViewController.swift` with the staging
   logic outlined in `MASTER_PLAN.md` §4.2 (Stage and Defer). Until that
   exists, the default behavior is fine for review screenshots.
3. Wire the App Group on the new target.
4. The extension links *only* `Core` (no UIKit-heavy imports). Keep
   memory peak under ~80 MB.

Test:
```bash
# In Simulator: open Photos, tap Share, choose Codex.
# The extension stages the image into App Group and opens
# codex://share?token=<id>. Codex receives the URL via the deep-link
# router and shows ShareImportScreen.
```

---

## 6. Add the App Intents bundle

iOS 16 supports App Intents in-process — you don't strictly need a
separate target, just register `AppIntent` types in the main app.

1. Create `ios/CodexIntents/` group.
2. Implement `RunActionOnFileIntent`, `OpenWorkspaceIntent`,
   `OCRFileIntent`, `ConvertImageToPDFIntent`, `SaveToWorkspaceIntent`
   per `MASTER_PLAN.md` §4.4. Each delegates to `CodexActionsNative` via
   the existing handler ids.
3. Register them in an `AppShortcutsProvider` so they auto-appear in
   Shortcuts and Spotlight.

**Validate:** open the Shortcuts app on the simulator → New Shortcut →
search "Codex" → all 5 intents appear.

---

## 7. Add the Widget Extension

1. **File → New → Target → Widget Extension**. Name: `CodexWidgets`.
2. Add two widgets: `QuickActionsWidget` (small) and
   `RecentWorkspaceWidget` (medium). Each tap dispatches an `AppIntent`.
3. Wire the App Group.
4. Validate widget timeline reload via Darwin notifications when the
   workspace changes.

---

## 8. Configure `Info.plist`

Add at minimum:

```xml
<key>CFBundleURLTypes</key>
<array>
  <dict>
    <key>CFBundleURLSchemes</key>
    <array>
      <string>codex</string>
    </array>
  </dict>
</array>

<key>NSPhotoLibraryUsageDescription</key>
<string>Choose images to convert into PDFs or run OCR on.</string>

<key>NSDocumentsFolderUsageDescription</key>
<string>Save converted files into Files.</string>
```

The `codex://` scheme is required for `useDeepLinkRouter` to receive
share callbacks.

---

## 9. Privacy Manifest (`PrivacyInfo.xcprivacy`)

Apple requires a privacy manifest for new submissions. We collect:

- **No tracking** in v1.
- **Diagnostics** opt-in via Settings (telemetry flag).
- **User content**: workspace files stay on device + cloud build (when
  configured by user).

Generate the file via Xcode's privacy manifest editor and commit it to
the iOS target.

---

## 10. First successful build → MVP Phase 1 deliverable

The Phase 1 success criterion in `MASTER_PLAN.md` §13.3 is:

> Image→PDF works end-to-end via Share Extension AND via App Intent.

To check this:

1. Send a photo to Codex via Share Sheet → ShareImport opens →
   `image_to_pdf` handler runs → PDF saved into the active workspace.
2. From Shortcuts: run "Convert Image to PDF" → same outcome.

When both pass, mark Phase 1 complete in the master plan and start
Phase 2 (more actions, more polish).

---

## What to skip for v1

Per `MASTER_PLAN.md` §2.2, the following are **out of scope** for the
initial submission. Do not gold-plate them now:

- DOCX/XLSX accuracy beyond text-only.
- Action Packs (signed user-installable handlers).
- Workflow DAG / branching.
- HTML mini-tools.
- SSH / remote shells.
- macOS / Android.

---

## Common failure modes

| Symptom | Likely cause | Fix |
|---|---|---|
| `NativeModules.CodexTerminalNative` is undefined | Bridge files not added to target, or RN ObjC++ bridging header missing | Re-do Step 3 |
| Share Extension memory spike → OS kill | Heavy library loaded in extension | Keep extension Swift-only; no RN, no PDF processing |
| App Intent missing from Shortcuts | `AppShortcutsProvider` not registered | Re-check Step 6 |
| Widget shows "Unable to load" | App Group entitlement mismatch | Verify the group id matches across all targets |
| `pod install` fails on M-series Mac | Old CocoaPods | `sudo arch -x86_64 gem install ffi` then retry |
