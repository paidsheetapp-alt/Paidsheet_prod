# PaidSheet — iOS launch guide

This app was Android-only. The `ios/` folder is now a fully scaffolded Capacitor
iOS project. iOS apps can **only** be built, signed, and submitted from a **Mac
with Xcode** — everything in this repo is ready; the remaining work is the Mac +
console steps below.

| Thing | Value |
|-------|-------|
| Bundle ID | `com.paidsheet.app` (matches Android) |
| Version | `1.0.3` (`MARKETING_VERSION`, matches Android `versionName`), build `1` (`CURRENT_PROJECT_VERSION`) |
| Firebase project | `paidsheet-2a327` |
| Push | Firebase Cloud Messaging via APNs (existing FCM backend, unchanged) |

---

## What's already been done in the repo (Windows side) ✅

- `@capacitor/ios` installed and `npx cap add ios` run → `ios/` Xcode project created.
- `ios/App/App/AppDelegate.swift` — Firebase initialised + **APNs→FCM token bridge**
  so the existing `@capacitor/push-notifications` `registration` listener receives a
  real **FCM** token (which the backend targets). No backend changes needed.
- `capacitor.config.ts` — `presentationOptions` set to `['badge','sound']` so iOS
  doesn't double-notify in the foreground (in-app toast handles it, like Android).
- `ios/App/App/Info.plist` — added `remote-notification` background mode and the
  camera / photo-library usage strings (needed for avatar + payment-QR uploads).
- App icons + splash generated into `Assets.xcassets` from `assets/icon.png`.
- `ios/App/App/GoogleService-Info.SAMPLE.plist` — template; replace with the real
  file from Firebase (step 2).
- `ios/.gitignore` added for Xcode/SPM build artifacts.

---

## Step 1 — Firebase: register the iOS app

1. Firebase console → project **paidsheet-2a327** → Add app → **iOS**.
2. Apple bundle ID: **`com.paidsheet.app`**. App nickname: `PaidSheet iOS`.
3. Download **`GoogleService-Info.plist`**.
4. Put it at `ios/App/App/GoogleService-Info.plist` (real name, no `.SAMPLE`).
   In Xcode drag it into the `App` group, tick **Copy items if needed** and target **App**.

## Step 2 — Apple Developer: APNs auth key (so FCM can reach iPhones)

1. [developer.apple.com](https://developer.apple.com) → Certificates, IDs & Profiles → **Keys** → **+**.
2. Create a key with **Apple Push Notifications service (APNs)** enabled. Download the
   `.p8` (you can only download once). Note the **Key ID** and your **Team ID**.
3. Firebase console → project settings → **Cloud Messaging** → *Apple app configuration*
   → upload the `.p8`, enter Key ID + Team ID.
4. Confirm an **App ID** for `com.paidsheet.app` exists with the **Push Notifications**
   capability enabled (Identifiers section).

## Step 3 — On the Mac: open the project & add Firebase

```bash
git clone <repo> && cd PaidSheet
npm install
npm run build          # produces dist/
npx cap sync ios       # copies web build + plugins into ios/
npx cap open ios       # opens App.xcworkspace in Xcode
```

In Xcode:

1. **File ▸ Add Package Dependencies…** → paste
   `https://github.com/firebase/firebase-ios-sdk` → Add Package.
   When prompted for products, add **`FirebaseMessaging`** (pull in `FirebaseCore` if
   listed) to the **App** target. This is what makes the `import FirebaseCore` /
   `import FirebaseMessaging` lines in `AppDelegate.swift` compile.
2. Select the **App** target → **Signing & Capabilities**:
   - Set your **Team** (automatic signing).
   - Click **+ Capability** → add **Push Notifications**.
   - Click **+ Capability** → add **Background Modes** → tick **Remote notifications**.
3. Make sure `GoogleService-Info.plist` (step 1) is in the App target.

## Step 4 — Run on a real device

Push notifications do **not** work on the iOS Simulator — use a physical iPhone.
Build & run from Xcode; sign in, and confirm in the Xcode console you see
`[Push] Token registered`. Send a test task/bid/chat to verify delivery.

## Step 5 — App Store submission

1. [App Store Connect](https://appstoreconnect.apple.com) → **Apps ▸ +** → New App,
   bundle ID `com.paidsheet.app`.
2. In Xcode: set build number, **Product ▸ Archive**, then **Distribute App ▸ App Store Connect**.
3. Fill in App Store listing: screenshots, description, **privacy policy URL**
   (already live — see `PROJECT.md`), and the **App Privacy** questionnaire
   (declare: contact info/email, user content/photos, and push token usage).
4. Submit for review.

---

## Re-syncing after web changes

Any time the React app changes, rebuild and sync before archiving:

```bash
npm run build && npx cap sync ios
```

## Notes / gotchas

- **SPM, not CocoaPods.** Capacitor 8 uses Swift Package Manager, so there is no
  `Podfile`. Add Firebase via the Xcode package UI (step 3), not `pod install`.
- The push **client code is platform-agnostic** already
  (`frontend/src/lib/pushNotifications.ts` sends `platform: Capacitor.getPlatform()`),
  and the Supabase FCM fan-out targets FCM tokens — so iOS devices slot into the
  existing pipeline once they register an FCM token.
- Keep iOS `MARKETING_VERSION` in step with the Android `versionName` on each release.
