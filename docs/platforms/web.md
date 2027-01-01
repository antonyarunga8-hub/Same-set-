# Web and PWA

**Status: built and tested in Chromium.** Not yet tested in Safari or Firefox. Not deployed.

## Build

`pnpm build:web` writes `apps/web/dist`. Hosting settings, security headers and the API rewrite are in `firebase.json`.

## Installable app

The manifest, icons and service worker are included. The service worker keeps the app shell for offline opening. It never stores API responses, because they are private, so lists need a connection.

## Push

Needs a VAPID key. On iPhone, push works only after the app is added to the Home Screen.

## Remaining before launch

- Test on Safari and Firefox, and on real phones
- Have someone who uses a screen reader try the main journeys
- Check loading time on a slow phone. The first load is about 330 KB compressed, most of it Firebase
