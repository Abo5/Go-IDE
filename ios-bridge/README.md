# iOS Bridge

Native iOS Swift / Objective-C sources that expose the Swift packages
(`Core`, `TerminalKit`, `EditorKit`) to React Native via TurboModules.

These files are kept outside the (currently empty) `ios/` directory so
they're not coupled to a specific Xcode project layout. When the Xcode
project is created (Phase 1.5), drag these into the **`Codex`** target:

- `CodexTerminal/` — bridges `TerminalKit.TerminalSession`
- `CodexActions/` — bridges `Core.ActionRegistry`
- `CodexFiles/` — workspace + share-staging file APIs

## Wiring (when the iOS project exists)
1. Add the Swift packages as local SPM dependencies
   (`File → Add Packages... → Add Local`).
2. Add this `ios-bridge/` folder to the project (Create groups, target =
   Codex).
3. Ensure the bridging header is generated (Xcode does this automatically
   when both Swift and Objective-C files are present).
4. Verify by importing `NativeModules` from RN: `NativeModules.CodexTerminalNative`
   should be defined.

## Testing
Pure-Swift tests live in `swift-packages/<pkg>/Tests`. The bridge layer
is intentionally thin (a JSON-shape adapter), so we test it via XCUITest
once the iOS app exists, not via unit tests here.
