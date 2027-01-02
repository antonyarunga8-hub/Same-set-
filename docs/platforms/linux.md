# Linux

**Status: compiles, packages and opens in GitHub Actions**, on Ubuntu 22.04. [This picture](../../assets/screenshots/desktop/linux-desktop-app.jpg) is its window, showing the homepage without a server. Nobody has used the installed app yet. Use the **Platforms** workflow, or build on Linux.

Install the system packages first (Debian and Ubuntu):

```
sudo apt install libwebkit2gtk-4.1-dev build-essential libssl-dev libayatana-appindicator3-dev librsvg2-dev
```

Then use the same commands as [Windows](windows.md). The result is `.deb`, `.rpm` and `.AppImage`.

## Remaining steps

- Test on Ubuntu and Fedora. Camera support in WebKitGTK varies, so entering a code by link must keep working
- App Check and updates, as for Windows
