# Windows

The desktop app is a Tauri window around the web app, in `apps/desktop`. The page has no access to the computer: no commands are registered. Links to other sites open in your normal browser.

**Status: compiles and packages in GitHub Actions.** The installer is not signed, and nobody has used the installed app yet.

## Build

You need Rust, the Visual Studio C++ build tools and WebView2, which Windows 11 includes. Set the two `VITE_` origins first.

```
pnpm --filter @same-set/desktop icons
pnpm --filter @same-set/desktop bundle
```

Installers appear in `apps/desktop/src-tauri/target/release/bundle`.

## Remaining steps

- Code signing. Without it Windows shows a SmartScreen warning. A certificate costs money
- App Check for desktop. There is no built-in provider, so use a custom one
- Automatic updates, with the Tauri updater and its own signing key
- Test on Windows 10 and with a pen display
