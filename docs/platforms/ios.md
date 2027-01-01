# iOS

**Status: configured, not compiled.** Building needs a Mac, which was not available.

## Remaining steps

1. Use Node.js 24 or newer for this folder. Capacitor 9 needs it. On a Mac with a current Xcode, set the two `VITE_` origins as for [Android](android.md).
2. Run `add:ios`, `sync` and `open:ios` from `apps/mobile`.
3. Run `node scripts/mobile-permissions.mjs` to add the camera and photo descriptions.
4. Choose your team and bundle ID. An Apple Developer account costs money and needs the owner's approval.
5. Add Associated Domains for universal links, and host `apple-app-site-association`.
6. Use App Attest for App Check, and the Capacitor push plugin with an APNs key for push.
7. Test on an iPhone and an iPad with Apple Pencil, then send to TestFlight.

## Review risks

Apple may reject a thin web shell. Native camera scanning and push help. Account deletion, blocking, reporting and moderation are required for social apps, and exist.
