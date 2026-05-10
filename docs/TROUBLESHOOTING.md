# Troubleshooting

Common issues you may hit while developing Codex, plus the fix that
worked. If you hit something not listed here, open an issue with the
**bug report** template — your future self will thank you.

## JS / RN / Jest

### "Cannot find module 'react-native-async-storage/async-storage'"

You're running a code path that imports the AsyncStorage adapter
without the package installed. We import lazily, so this should never
happen at runtime — but if you've cleared `node_modules`:

```bash
npm install
```

If you intentionally don't have AsyncStorage (e.g., on web), the
adapter falls back to `MemoryKVStore` and logs nothing. The wrapper
in `src/workspace/asyncStorageKV.ts` is the single import site.

### Jest "Test suite failed to run" on a file you didn't write

Likely cause: a file inside `src/**/__tests__/` that doesn't actually
contain tests (a helper, fixture, or harness). Jest auto-discovers
everything in `__tests__/` by default. Either:

- rename the file outside `__tests__/`, **or**
- add it to `jest.testPathIgnorePatterns` in `package.json`.

Our `harness.tsx` uses the second option.

### Metro complains about a cached module after a refactor

Burn the cache:

```bash
npx react-native start --reset-cache
# or
rm -rf $TMPDIR/metro-* && npm start
```

### "TypeError: Converting circular structure to JSON" in a test

You called `JSON.stringify(renderer.toJSON())` on a tree that contains
a `<Modal>` or context Provider. Use `findAllByProps` /
`findAllByType`, or walk the tree with a custom helper (see
`collectText` in `ShareImportScreen.test.tsx`).

### Coverage gate failing locally but green in CI

Coverage instrumentation slows tests; if your perf benchmark is too
tight, instrumented runs fail first. Look at
`src/__tests__/perf.bench.test.ts` — the budgets there are already
≥10× the laptop baseline. Don't tighten without re-measuring.

## TypeScript

### "Cannot find name 'Buffer'"

We deliberately don't depend on Node's `Buffer` in app code (it's not
in RN). Use the inline UTF-8 byte counter in `src/workspace/store.ts`
as a pattern, or pull `@types/node` only into the test file via a
triple-slash directive:

```ts
/// <reference types="node" />
```

### "Property 'unmount' does not exist on type 'never'"

TS narrows a variable assigned only inside a closure to `never` after
the closure returns. Cast at the use site:

```ts
(renderer as TestRenderer.ReactTestRenderer | null)?.unmount();
```

(Or refactor so the assignment happens synchronously in the closure
TS can see.)

## Cloud services

### `go test ./...` fails with "directory prefix . does not contain modules"

You ran the command from `cloud-services/` (workspace root). Each
service is its own module — `cd` into the specific one:

```bash
( cd cloud-services/lsp-service && go test ./... )
```

### Integration tests hang

The TS integration test spawns the Go binary via `go run .`. If your
machine is slow, the 30-second healthz timeout may fire before the
binary compiles. Pre-warm the module cache:

```bash
( cd cloud-services/lsp-service && go mod download )
```

### "websocket: bad handshake" hitting the LSP service

Make sure the URL is `ws://...` (or `wss://`), not `http://`. The
client adds `?token=...` automatically when `authToken()` returns
non-null.

### Docker compose port already in use

```bash
# Find who's using the port:
lsof -i :8080
# Or just bring everything down and re-up:
npm run cloud:down && npm run cloud:up
```

## Android

### `Module was compiled with an incompatible version of Kotlin` building `:gradle-plugin`

You're on Linux/JDK 21 with Gradle 8.3 trying to build RN 0.72.6's
`@react-native/gradle-plugin`. The plugin's bytecode targets Kotlin 1.7
but Gradle 8.3 bundles Kotlin 1.9, so its compiler refuses to mix them.

**Fix locally**:
- Use **JDK 17** (we ship `~/.gradle/jdks/eclipse_adoptium-17-…`).
- Open the project in Android Studio — it bundles a compatible JDK +
  Gradle daemon and the issue goes away.
- Or upgrade to React Native 0.74+ (separate task; affects the entire
  app), which ships a Kotlin-1.9-compiled gradle-plugin.

**CI** uses `android-actions/setup-android` which provisions a
compatible matrix; you don't have to think about this in pull requests.

### `Could not find com.facebook.react:react-android`

`npm install` wasn't run, or it ran in the wrong directory. The Gradle
build resolves React Native's android lib from `node_modules/react-
native/android/`. Re-run `npm install` from the repo root.

### `SDK location not found`

Set `ANDROID_HOME` to your SDK root, or create
`android/local.properties` with `sdk.dir=/path/to/sdk`. The repo does
not commit `local.properties` (it's per-machine).

### Emulator OCR returns empty text

ML Kit text recognition needs Google APIs. Use a "Google APIs"
emulator image, not "AOSP". Verify with:
```bash
adb shell pm list packages com.google.android.gms
```
Empty output = AOSP image, OCR will silently return empty results.

### `npm run android` hangs at "Starting JS server"

Metro is already running on port 8081 from a previous session. Find it:
```bash
lsof -i :8081
kill -9 <pid>
```

### Building a 100% offline debug APK on Linux/Pi (May 2026 recipe)

The combination of RN 0.72.6 + AGP 8 + Gradle 8.3 + JDK 21 (which Linux
distros ship by default) hits about a dozen sharp edges. This is the
exact sequence that produced a working installable APK on a Raspberry
Pi 5 against a real Huawei device:

1. **Use JDK 17, not 21**. Gradle has one cached at
   `~/.gradle/jdks/eclipse_adoptium-17-aarch64-linux.2/`; export
   `JAVA_HOME` to it before running `gradlew`. JDK 21 fails on the
   Kotlin metadata mismatch even with the workaround below.

2. **Patch `node_modules/@react-native/gradle-plugin/build.gradle.kts`**
   to skip the Kotlin metadata version check (Gradle 8.3 bundles
   Kotlin 1.9 stdlib, the plugin pins compiler to 1.7.22):
   ```kts
   tasks.withType<KotlinCompile> {
     kotlinOptions {
       jvmTarget = JavaVersion.VERSION_17.majorVersion
       freeCompilerArgs = freeCompilerArgs +
         listOf("-Xskip-metadata-version-check")
     }
   }
   ```
   This patch is wiped on `npm install`; re-apply it as part of CI.

3. **NDK**: pin `ndkVersion` in `android/build.gradle` to whatever
   you actually have installed (`ls $ANDROID_HOME/ndk`). The default
   `23.1.7779620` is rarely present. `27.1.12297006` works fine.

4. **`buildFeatures.buildConfig = true`** is required by AGP 8 and
   missing from many community libraries. Force it on for the whole
   build via root `build.gradle`'s `allprojects.afterEvaluate`. The
   same block also pins JVM target to 11 across every JavaCompile and
   KotlinCompile task — mixing 11 and 17 across modules trips the
   "Inconsistent JVM-target" check.

5. **`react-native-screens@3.30+` requires RN 0.74**. On RN 0.72,
   `BaseReactPackage` doesn't exist yet. Pin to `~3.29.0`:
   ```bash
   npm install --legacy-peer-deps react-native-screens@3.29.0
   ```

6. **`MainApplication.kt` / `MainActivity.kt`** must use the RN 0.72
   shape. The `DefaultReactNativeHost`, `DefaultReactActivityDelegate`,
   and `DefaultNewArchitectureEntryPoint` symbols only exist in 0.74+.
   Override `getReactNativeHost()` as a Java method (not the Kotlin
   `reactNativeHost` property), and use the plain
   `ReactActivityDelegate(this, mainComponentName)`.

7. **Launcher icons**: with `minSdkVersion = 26`, you can ship just
   `mipmap-anydpi-v26/ic_launcher.xml` + `ic_launcher_round.xml` as
   adaptive-icon XML pointing at a vector foreground in
   `drawable/`. No PNGs needed. Below 26 you need PNGs in every
   `mipmap-?dpi/` — easier to bump `minSdk`.

8. **`debug.keystore`** is referenced by gradle's signing config but
   not committed. Generate it with:
   ```bash
   keytool -genkeypair -v -keystore android/app/debug.keystore \
     -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 \
     -storepass android -keypass android \
     -dname "CN=Android Debug,O=Android,C=US"
   ```

9. **ML Kit Arabic** does not exist as a published artifact (Latin /
   Chinese / Devanagari / Japanese / Korean only, as of 2026). Drop
   the dep and have the OCR handler fall through to
   `text-recognition` (Latin) — the `OcrScriptDetectionTest` keeps
   the language-tag mapping documented for when we add Tesseract.

10. **JS bundle for offline run**: a debug APK by default expects
    Metro on `localhost:8081`. To install a self-contained APK on a
    real device with no Metro:
    ```bash
    npx react-native bundle --platform android --dev false \
      --entry-file index.js \
      --bundle-output android/app/src/main/assets/index.android.bundle \
      --assets-dest android/app/src/main/res
    ```
    Then re-run `./gradlew :app:assembleDebug`. The bundle gets
    packaged into the APK assets and the app loads from there.

After all ten, `./gradlew :app:assembleDebug` produces a ~190 MB
universal APK that installs and runs offline on any arm64-v8a Android
8+ device. See `docs/ANDROID_BRING_UP.md` for the install-and-launch
commands.

## iOS (when macOS is set up)

### `pod install` fails on Apple Silicon

```bash
sudo arch -x86_64 gem install ffi
( cd ios && arch -x86_64 pod install )
```

### `NativeModules.CodexTerminalNative` is undefined

The bridge sources weren't added to the iOS target. Re-do step 3 in
[`docs/IOS_BRING_UP.md`](./IOS_BRING_UP.md). Specifically:

- All `.m` files must be in the **Codex** target (target membership
  in the inspector).
- Each `.swift` file in the bridge must be in the same target.
- The bridging header (`Codex-Bridging-Header.h`) must exist; Xcode
  prompts to create it the first time you mix Swift + Obj-C.

### Share Extension immediately killed by iOS

Memory spike. Common causes:

- Loading `react-native` in the extension (don't — keep extensions
  Swift-only).
- Materializing a full PDF in memory before staging. Use streaming
  copy via `FileManager`.

Profile with Xcode → Debug → Memory Report.

### App Intent doesn't show up in Shortcuts

Check `AppShortcutsProvider` is registered in the Codex target. Then
delete the app from the simulator and reinstall — Shortcuts caches
intent metadata aggressively.

## Lint / format

### Lint warnings only show locally

`npm run lint` runs on every PR. If yours is local-only, your branch
is probably ahead of `main` — rebase. If still inconsistent, your
editor is using a different ESLint version; see `.eslintrc.js` and
match.

### Prettier disagrees with ESLint

Both should be aligned via `.prettierrc` and `.eslintrc.js`. If a
specific rule conflicts, lint wins (we don't run `prettier --check`
in CI yet). File an issue if you see a real conflict.
