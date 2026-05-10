# Play Store release checklist

End-to-end recipe for publishing Codex to Google Play. Read in order
the first time; subsequent releases just need the **Per-release**
section.

> Counterpart to `IOS_BRING_UP.md` — but Play Store reviews are
> meaningfully kinder than App Review, so a clean path through this
> doc usually means a clean release.

## Prerequisites

| Asset | Notes |
|---|---|
| Google Play Console account | $25 one-time for personal accounts |
| Upload keystore | Generated once, never lose, never check in |
| Privacy policy URL | Required by Play; can be a GitHub Pages doc |
| Screenshots | At least 2 phone screenshots; tablet optional |
| Feature graphic | 1024×500 PNG/JPG — branding banner |
| App icon | Already in `android/app/src/main/res/mipmap-*` |
| Short description | ≤ 80 chars |
| Long description | ≤ 4000 chars |
| Content rating questionnaire | Filled in console |
| Data safety form | Required as of 2022 |

## 1. Generate the upload keystore (one-time)

```bash
keytool -genkey -v \
  -keystore codex-upload.keystore \
  -alias codex \
  -keyalg RSA -keysize 2048 -validity 10000

# Note the password and alias somewhere secure (1Password, etc.).
```

**Do not commit the keystore.** Add to `.gitignore`:

```
android/codex-upload.keystore
android/keystore.properties
```

Add `android/keystore.properties` (not committed):

```properties
CODEX_UPLOAD_STORE_FILE=codex-upload.keystore
CODEX_UPLOAD_KEY_ALIAS=codex
CODEX_UPLOAD_STORE_PASSWORD=<store password>
CODEX_UPLOAD_KEY_PASSWORD=<key password>
```

## 2. Wire signing into `app/build.gradle`

Replace the `signingConfigs.release` placeholder (currently uses the
debug keystore) with:

```groovy
signingConfigs {
    release {
        def props = new Properties()
        def f = file("../keystore.properties")
        if (f.exists()) props.load(f.newDataInputStream())
        storeFile     file(props['CODEX_UPLOAD_STORE_FILE'] ?: 'debug.keystore')
        storePassword props['CODEX_UPLOAD_STORE_PASSWORD'] ?: ''
        keyAlias      props['CODEX_UPLOAD_KEY_ALIAS']     ?: 'androiddebugkey'
        keyPassword   props['CODEX_UPLOAD_KEY_PASSWORD']  ?: ''
    }
}
buildTypes {
    release {
        signingConfig signingConfigs.release
        // ... rest unchanged ...
    }
}
```

Verify locally:

```bash
cd android && ./gradlew bundleRelease
# AAB at: app/build/outputs/bundle/release/app-release.aab
```

## 3. Privacy & data safety

### Privacy policy

Codex collects:
- **No personal data** by default. Telemetry is opt-in.
- **Workspace files** stay on-device unless the user configures cloud
  services (Settings → Cloud) and explicitly runs a build/LSP request.
- **Audit log** entries are local-only until exported via Share.

Draft a one-page policy that says exactly that. Host it anywhere
public (GitHub Pages, your domain, etc.) — Play needs a URL.

### Data safety form (Play Console → Policy → Data safety)

| Question | Answer |
|---|---|
| Does your app collect or share user data? | Yes (only when cloud is configured) |
| Personal info? | No |
| Files & docs? | Yes — only when user shares to Codex or runs cloud build |
| Encrypted in transit? | Yes (HTTPS / WSS to user-configured endpoints) |
| Can users request deletion? | Yes — Settings → Workspaces → Delete |
| Is data collection optional? | Yes — fully local mode is the default |

### Permissions disclosure

We declare:

- `INTERNET` — cloud build / LSP / module resolver
- `READ_MEDIA_IMAGES` (Android 13+) — only requested when running an
  image-input action
- `READ_EXTERNAL_STORAGE` (≤ Android 12) — same as above

Each request is just-in-time, not on launch.

## 4. Listing assets

| Asset | Size | Source |
|---|---|---|
| App icon | 512×512 | `android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png` resized |
| Feature graphic | 1024×500 | TBD — design asset |
| Phone screenshots | min 2, max 8, 16:9 portrait | run on emulator + capture |
| Tablet screenshots | optional | post-MVP |

For the first submission, capture:

1. Home screen showing one demo workspace.
2. Workspace browser with files.
3. Editor with Go syntax highlighting.
4. Actions list.
5. Settings → Cloud (showing health badge).

```bash
# Capture from running emulator:
adb exec-out screencap -p > screen.png
```

## 5. Internal testing track

Before public release, push to **Internal testing**:

1. Play Console → Production → Setup → Internal testing → Create new release.
2. Upload `app-release.aab`.
3. Add testers (email list). Codex internal team minimum.
4. Roll out → testers see the app in Play Store after a few minutes.

This burns through Play's automatic review fastest (usually < 1 hour
for first internal tracks).

## 6. Closed → open testing

When internal testers have shaken out crashes:

1. Promote to **Closed testing** (still by email list / Google Group).
2. After a week or so of stability: promote to **Open testing**
   (anyone with the link can install). Some users prefer Open over
   waiting for production.
3. Production: only when crash-free sessions ≥ 99.5% on Open.

## 7. Per-release checklist

For every subsequent release:

- [ ] Bump `versionCode` (must be strictly greater than previous) and
      `versionName` in `android/app/build.gradle`.
- [ ] Update `CHANGELOG.md` under a new dated heading.
- [ ] `npm test` clean, lint clean, type-check clean.
- [ ] `( cd cloud-services/* && go test ./... )` clean.
- [ ] `( cd android && ./gradlew bundleRelease )` produces an AAB.
- [ ] Smoke-test the AAB on a real device (`./gradlew installRelease`).
- [ ] Update the data safety form if collection changed.
- [ ] Submit to whichever testing track is appropriate.
- [ ] Tag the release: `git tag -s v0.x.y -m "Release 0.x.y" && git push --tags`.

## 8. Common rejection causes (and how to avoid)

| Issue | Avoid by |
|---|---|
| Permissions you don't actually use | Audit `AndroidManifest.xml` against runtime requests; remove unused |
| Missing privacy policy | URL must be live; check before submission |
| Misleading screenshots | All screenshots must be real, not concept art |
| Background location | We don't use it; if you ever do, expect a long review |
| Cleartext traffic in release | `usesCleartextTraffic="true"` only in debug variants |

## 9. Future: alternative stores

- **F-Droid**: open-source-only. Codex is dual-licensed-TBD; eligibility depends on the license decision.
- **Amazon Appstore**: separate AAB upload, no review on parity.
- **Samsung Galaxy Store**: separate listing; useful for Samsung-specific markets.

These are post-MVP. Play Store is the bar for v1.
