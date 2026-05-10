# Android bring-up

This document is the step-by-step recipe for getting Codex running on
an Android device (or emulator). Counterpart to `IOS_BRING_UP.md`.

> **Status:** Android is the active delivery target — see ADR-0005.
>
> **Last verified:** Linux, JDK 21, Android SDK with API 33/34/36
> installed. Build tested via `./gradlew assembleDebug`.

## 0. Prerequisites

| Tool | Version | Verify |
|---|---|---|
| Node | 18+ (we use 22) | `node -v` |
| JDK | 17+ (we ship 21) | `java -version` |
| Android SDK | platforms 33+ | `ls $ANDROID_HOME/platforms` |
| Android NDK | 23+ | `ls $ANDROID_HOME/ndk` |
| `adb` | any | `adb version` |

```bash
# Set up environment if not already (typical Linux):
export ANDROID_HOME=$HOME/Android/sdk
export PATH=$PATH:$ANDROID_HOME/platform-tools:$ANDROID_HOME/cmdline-tools/latest/bin
```

## 1. Install JS deps

```bash
cd /path/to/codex
npm install
```

This pulls React Native + AsyncStorage + zod + everything else.

## 2. First-time Gradle setup

The project ships a Gradle wrapper config (`android/gradle/wrapper/`)
but not the wrapper jar/script — those are downloaded on first run.
On a fresh checkout:

```bash
cd android
gradle wrapper --gradle-version 8.3   # one-time, if `gradlew` is missing
./gradlew tasks                       # downloads Gradle 8.3 + sanity-checks
```

If your machine doesn't have a global `gradle`, install once via
`brew install gradle` / `sdk install gradle` / your package manager,
or copy the wrapper from any RN 0.72 project.

## 3. Build a debug APK

> Note: on Linux/JDK 21 hosts, **export `JAVA_HOME` to a JDK 17 first**
> (Gradle's bundled one at `~/.gradle/jdks/eclipse_adoptium-17-…`
> works). RN 0.72 + Gradle 8.3 won't build under JDK 21.
> See `docs/TROUBLESHOOTING.md` → "Building a 100% offline debug APK
> on Linux/Pi" for the full ten-step recipe — every gotcha that the
> first build hit on a fresh tree is documented there.

```bash
cd android
./gradlew assembleDebug
# APK at: app/build/outputs/apk/debug/app-debug.apk (~190 MB universal)
```

First build pulls a lot of dependencies and takes 5–15 minutes (longer
on a Raspberry Pi — about 25 min cold). Later builds are incremental
(under a minute for source changes).

## 4. Run on emulator or device

### Emulator

```bash
$ANDROID_HOME/emulator/emulator -list-avds
$ANDROID_HOME/emulator/emulator -avd <name>      # one terminal
adb wait-for-device

# In another terminal:
npm start                                          # Metro bundler
npm run android                                    # build + install + launch
```

### Real device (USB debugging)

```bash
adb devices                                        # confirm device shows
npm run android
```

Reload by shaking the device or `adb shell input keyevent 82` →
"Reload".

### Self-contained debug APK (no Metro needed)

If the device can't reach the dev machine (different LAN, USB-only,
production demo), bundle the JS into the APK so the app launches
offline:

```bash
# from the repo root
npx react-native bundle --platform android --dev false \
  --entry-file index.js \
  --bundle-output android/app/src/main/assets/index.android.bundle \
  --assets-dest android/app/src/main/res

# then rebuild
cd android && ./gradlew :app:assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
adb shell am start -n com.codex/.MainActivity
```

This produces an APK that no longer talks to Metro at boot — the
`Unable to load script` warning goes away and the app renders straight
from the bundled `index.android.bundle` asset.

## 5. Wire the deep-link receiver (manual sanity check)

```bash
adb shell am start -W -a android.intent.action.VIEW \
  -d "codex://share?token=test" com.codex
```

App should open and route to ShareImportScreen. The token won't
resolve (no staged file), so you'll see "Unknown share token" — that
proves routing works.

For the full share flow, share an image from Photos to Codex.

## 6. ML Kit OCR — first-run model fetch

ML Kit's text-recognition model lives **on-device**, but the first
call downloads it from Play services (~10 MB). On the emulator, this
needs Google APIs image, not the AOSP-only image. Verify with:

```bash
adb shell pm list packages com.google.android.gms
# Empty output → AOSP image without GMS. Use a "Google APIs" emulator image.
```

## 7. Cloud services (optional but useful)

```bash
# Run cloud services locally:
npm run cloud:up

# In Codex → Settings → Cloud, set:
#   Module Resolver: http://10.0.2.2:8080      # 10.0.2.2 = host from emulator
#   Build Service:   http://10.0.2.2:8081
#   LSP Server:      ws://10.0.2.2:8082/v1/lsp
```

For a real device on the same Wi-Fi, use the host machine's IP instead
of `10.0.2.2`.

## 8. Release build (signed)

For Play Store submission you need a real keystore. The repo ships a
debug keystore only.

```bash
keytool -genkey -v -keystore my-release-key.keystore \
  -alias codex -keyalg RSA -keysize 2048 -validity 10000
```

Then add to `android/gradle.properties`:

```
CODEX_UPLOAD_STORE_FILE=my-release-key.keystore
CODEX_UPLOAD_KEY_ALIAS=codex
CODEX_UPLOAD_STORE_PASSWORD=...
CODEX_UPLOAD_KEY_PASSWORD=...
```

And update `app/build.gradle` `signingConfigs.release` to read those
properties (template lives in the React Native docs).

```bash
./gradlew bundleRelease   # AAB for Play Store
```

## What's not wired yet

- App Widgets (App Widgets API — different from iOS WidgetKit).
- Android shortcuts (App Actions/Assistant integration).
- Background workers for long-running OCR (we'll use WorkManager when
  needed).
- Foreground service for the cloud build long-poll (currently we just
  hold the request open).
- Right-to-left layout direction is supported via `supportsRtl`, but
  full Arabic UX needs the linguistic review pass that ADR-0005
  defers to a follow-up.

## Common failure modes

| Symptom | Fix |
|---|---|
| `SDK location not found` | Set `ANDROID_HOME` and / or create `android/local.properties` with `sdk.dir=…` |
| `Could not find com.facebook.react:react-android` | `npm install` then re-run Gradle. RN ships its android lib via npm. |
| `Cannot run program "node"` from Gradle | Make sure `node` is on the PATH that launched Gradle. On macOS via Android Studio, set the Node path in Studio's "Environment variables" if needed. |
| ML Kit OCR returns empty text | Emulator image is AOSP-only. Use a "Google APIs" image or a real device. |
| `No connected devices` | `adb devices` empty. Plug in / start emulator / accept USB-debug prompt. |
| `Hermes` errors at runtime | Confirm `hermesEnabled=true` in `gradle.properties` matches `hermesEnabled` in `app/build.gradle` (they should). |
