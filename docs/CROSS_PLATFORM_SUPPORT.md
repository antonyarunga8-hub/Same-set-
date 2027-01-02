# Cross-platform support

One web app runs everywhere. The desktop and phone apps are thin shells around it.

| Platform | Built with | Status | Not done |
|---|---|---|---|
| [Web](platforms/web.md) | React | Works. Tested in Chromium at computer and phone sizes | Safari, Firefox, real phones |
| [Installed from the browser](platforms/web.md) | Web manifest and service worker | Built. Opens offline, but lists need a connection | Testing on real phones |
| [Linux](platforms/linux.md) | Tauri 2 | Compiles and packages on GitHub. Opens there and shows the homepage, with no server | Use by a person, signing, updates |
| [Windows](platforms/windows.md) | Tauri 2 | Compiles and packages on GitHub | First run, signing, updates |
| [macOS](platforms/macos.md) | Tauri 2 | Compiles and packages on GitHub | First run, signing, notarisation |
| [Android](platforms/android.md) | Capacitor 9 | A debug app compiles on GitHub | First run, App Check, push, store listing |
| [iOS](platforms/ios.md) | Capacitor 9 | Compiles for the simulator on GitHub | First run, signing, App Check, push, store listing |

The DJ Studio has been tested only in Chromium. See [audio, browsers and devices](platforms/audio.md). Connecting Spotify or Apple Music happens on the website and then shows in every app. The iPhone app sells nothing.

Nothing is signed or published, and there are no downloads for members.

## Icons and launch screens

The desktop icons come from `assets/brand/app-icon-1024.png`. `node scripts/mobile-branding.mjs` puts the icon and launch screen into the Android and iOS projects after Capacitor creates them. The **Platforms** workflow does both.

## Try a build

Run the **Platforms** workflow on GitHub, or push to a `platform/**` branch, then download the result from that run. Without the repository variables it opens but cannot connect to a server.
