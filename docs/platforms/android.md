# Android

**Status: project prepared, not compiled.** No APK has been built or run.

The Android app is a Capacitor shell around the web app, in `apps/mobile`.

## Remaining steps

1. Use Node.js 24 or newer for this folder. Capacitor 9 needs it. Install Android Studio with a current SDK and JDK 21.
2. Set `VITE_API_ORIGIN` and `VITE_PUBLIC_ORIGIN` to the production address in `apps/web/.env.production.local`.
3. Create the project and copy the app in:

```
pnpm --filter @same-set/mobile add:android
pnpm --filter @same-set/mobile sync
pnpm --filter @same-set/mobile open:android
```

4. Run `node scripts/mobile-permissions.mjs` to add the camera permission.
5. Add App Links so scanned codes open the app. Host `assetlinks.json` with your signing fingerprint.
6. Register the app in Firebase App Check with Play Integrity, and connect it through the Capacitor App Check plugin. Until then the API refuses the app when App Check is enforced.
7. For push, add the Capacitor push plugin and `google-services.json`. Web push does not work inside the shell.
8. Create icons from `assets/brand/app-icon-1024.png`.
9. Create an upload key and keep it out of the repository. Build an App Bundle and use the internal testing track.

## Test on a device

Registration, scanning a table code, signing with a finger, photo upload, messages, the back button, and large text.

## Store requirements

Privacy policy address, data safety form, account deletion link, moderation contact and an adult content rating that matches 18+.
