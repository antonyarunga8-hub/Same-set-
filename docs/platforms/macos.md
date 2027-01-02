# macOS

**Status: compiles and packages in GitHub Actions.** It is not signed, and nobody has used it on a Mac yet. Build on a Mac, or with the **Platforms** workflow.

Build with the same commands as [Windows](windows.md). The result is a `.dmg`.

## Remaining steps

- Signing and notarisation with an Apple Developer account
- `NSCameraUsageDescription` in a custom `Info.plist`, for scanning codes
- Test on Apple silicon and Intel
- App Check and updates, as for Windows
