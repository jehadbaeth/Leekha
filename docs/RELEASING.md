# Releasing

How a tagged release is cut. Written down from what v0.4.0 actually did, so
the next one does not have to be reconstructed from git history.

A release is a `vX.Y.Z` git tag plus a GitHub release with hand-written notes
and the app builds attached. The server is deployed separately (see
`DEPLOYMENT.md`); only redeploy as part of a release if the release changes
`apps/server` or the protocol.

## 1. Preconditions

- Node: use the version `better-sqlite3` was compiled against, or the server
  tests fail with a `NODE_MODULE_VERSION` mismatch. `nvm use 23` on the dev
  box; if you switch Node, run `pnpm rebuild better-sqlite3`.
- `pnpm test` and `pnpm sim` pass.
- Working tree clean, on `main`, pushed.

## 2. Bump the version

The version lives in exactly two places. Keep them identical (they drifted
once, see commit 27e8e0b):

| File | Fields |
|---|---|
| `apps/mobile/android/app/build.gradle` | `versionName "X.Y.Z"` and `versionCode` (**+1 every release**) |
| `apps/mobile/ios/App/App.xcodeproj/project.pbxproj` | `MARKETING_VERSION = X.Y.Z;` and `CURRENT_PROJECT_VERSION` (**+1**), both Debug and Release blocks |

Android refuses to install an APK over one with the same or a higher
`versionCode`, and the Play Store rejects it outright, so it must always grow.

## 3. Secrets needed for the build

Neither is in the repo. Keep both in the password manager.

- **Android keystore**: `apps/mobile/android/keystore.properties` plus the
  keystore file it points at. Without it `assembleRelease` still succeeds but
  produces an **unsigned** APK, which no phone will install.
- **Server switch token** (`LEEKHA_SERVER_SWITCH_TOKEN`): unlocks Settings >
  Server in the apps (see `MOBILE-PORT.md`). Generated once with
  `openssl rand -base64 32` and reused for every build; a build without it
  hides the Server row. Losing it only means the next build needs a new one.

## 4. Build

```bash
cd apps/mobile
LEEKHA_SERVER_SWITCH_TOKEN='…' pnpm run sync   # web build + cap sync, both platforms
```

The log must say `server switch enabled`.

**Android** (JDK 21, Android SDK 35):

```bash
cd android
JAVA_HOME=/usr/lib/jvm/java-21-openjdk ./gradlew assembleDebug assembleRelease
# app/build/outputs/apk/debug/app-debug.apk
# app/build/outputs/apk/release/app-release.apk   (signed only with keystore.properties)
```

**iOS** needs a Mac with Xcode, so build on the Mac after the same `sync`
(run `sync` there too, with the same token, so the bundle matches). The
v0.4.0 IPA was unsigned; a signed build needs a signing team set in Xcode.

Rename the artifacts to `leekha-vX.Y.Z-android-debug.apk`,
`leekha-vX.Y.Z-android-release.apk` and `leekha-vX.Y.Z-ios-unsigned.ipa`.

## 5. Tag and publish

```bash
git tag -a vX.Y.Z -m "vX.Y.Z"
git push origin vX.Y.Z
gh release create vX.Y.Z --title "vX.Y.Z - <headline>" --notes-file notes.md \
  [--prerelease] leekha-vX.Y.Z-*.apk leekha-vX.Y.Z-*.ipa
```

Notes follow the earlier releases: one paragraph summary, a section per area
of change, how to install, and an honest "verified / not verified" section.
Mark it a pre-release while the builds are debug or unsigned.
