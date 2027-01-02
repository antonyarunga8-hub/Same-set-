# Same Set

**Your music. Your people. Your history.**

Same Set is a concert wallet, a way for artists to sign for fans digitally, and a place to meet people with the same taste. Every autograph can be checked by anyone with its QR code.

> **Status:** version 0.1, working on local emulators. It has not been deployed, and there is no public site. See the [completion ledger](docs/product/completion-ledger.md) for what is finished, partly finished and not started.

![Concert wallet](assets/screenshots/concert-wallet/concert-wallet-dashboard.jpg)

*Every screenshot here was taken from the running app. The people, artists and events in them are synthetic.*

## Features

**Fans** keep a card for every concert, with a memory, photos and a lifetime timeline. They collect autographs, download and share cards, and find upcoming shows. If they choose to, they can be matched with people who share their artists, concerts, humour and concert style.

**Artists** apply and are verified by a person. They create limited editions, sign at a table with a rotating QR code or remotely, give their team exact permissions, post news and export reports.

**Staff** have nine roles covering verification, moderation, support, relationships, content with approval and versions, campaigns, a 26-week marketing calendar, automations, an AI drafting team and an audit log.

| Concert card with autograph | Signing an autograph |
|---|---|
| ![Concert card](assets/screenshots/concert-wallet/concert-memory-with-autograph.jpg) | ![Signing](assets/screenshots/autograph-studio/signing-an-autograph.jpg) |
| **Matching, with reasons** | **Checking an autograph** |
| ![Matching](assets/screenshots/ai-matching/music-and-humour-matching.jpg) | ![Verification](assets/screenshots/web/autograph-verification.jpg) |

## Quick start

You need Node.js 22 or newer, pnpm 10, Java 17 or newer, and about 4 GB of free memory. No cloud account.

```
pnpm install
pnpm build:functions
pnpm emulators
```

In a second terminal:

```
pnpm fixtures
pnpm dev:web
```

Open `http://localhost:5273`. `pnpm fixtures` prints test accounts for a fan, an artist and staff. [More about setup](docs/developer/setup.md).

## Technology

React, Vite and Tailwind CSS. Express on Cloud Functions. Firestore, Cloud Storage, Firebase Auth, App Check and Cloud Messaging. Claude for optional AI. Tauri for desktop and Capacitor for phones. TypeScript throughout.

## Architecture

Clients can read a little and write nothing. Every change goes through one API, which checks identity, permissions and input, then records privileged actions. Events go to an outbox, which drives the automations. [Architecture](docs/developer/architecture.md) · [Decisions and their costs](docs/decisions/README.md) · [Data model](docs/developer/data-model.md)

## Repository

| Path | Contents |
|---|---|
| `apps/web` | The app |
| `apps/functions` | API, automations, scheduler |
| `apps/desktop`, `apps/mobile` | Desktop and phone shells |
| `packages/core` | Shared rules: roles, schemas, matching, sealing |
| `tests` | Rules, integration, browser tests, fixtures, screenshots |
| `docs`, `assets` | Documentation, images and the marketing calendar |

## Configuration

Copy names from [.env.example](.env.example). Secrets go in Google Secret Manager, never in a file here. [Environment variables](docs/developer/environment.md)

## Autographs and trust

Each autograph is a fixed record, hashed with SHA-256 and sealed with an Ed25519 key. The app always shows which of four kinds a signature is: artist-authenticated, representative-issued, fan-uploaded, or unverified. Revoking adds to the history and never erases it. This is not a blockchain, and we do not claim it is.

## AI

Matching is plain arithmetic on what people chose to share, so each reason is true. AI is optional. It writes conversation openers and marketing drafts, stays inside a monthly budget, and publishes nothing without a person. Without a key it says it is not connected. [AI](docs/developer/ai.md)

## Privacy and security

Accounts start private. Matching, marketing, measurement and AI are off until someone turns them on. People can download or delete their data themselves. Nobody's live location is stored. [Privacy guide](docs/guides/privacy-and-your-data.md) · [Reporting a vulnerability](SECURITY.md)

## Platforms

| Platform | Status |
|---|---|
| Web and PWA | Built, and tested in Chromium |
| Windows, macOS, Linux | Compile in GitHub Actions. Unsigned, and not used by anyone yet. [Windows](docs/platforms/windows.md), [macOS](docs/platforms/macos.md), [Linux](docs/platforms/linux.md) |
| Android | A debug app compiles in GitHub Actions. Not run on a phone yet. [Android](docs/platforms/android.md) |
| iOS | Compiles for the simulator in GitHub Actions. Not run yet. [iOS](docs/platforms/ios.md) |

## Tests

| Command | Runs |
|---|---|
| `pnpm check` | Lint, types, unit tests, build |
| `pnpm test:emulated` | Security rules and API on emulators |
| `pnpm test:e2e` | Journeys in a browser |

[What is and is not covered](docs/developer/testing.md)

## Deployment

Not deployed yet. It needs a Firebase project on a paid plan, which is the owner's decision. [Steps](docs/developer/deployment.md)

## Documentation

[All documentation](docs/README.md). The guides for fans, artists and staff are also inside the app, under Help.

## Roadmap

1. Create a Firebase project, deploy to staging, test the second factor, App Check and push
2. Test on Safari, Firefox and real phones, and with people who use assistive technology
3. Legal review of privacy, terms and retention
4. Test the phone and desktop apps on real devices, then sign them
5. Connect live AI and ticketing keys, and review their output

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) and the [code of conduct](CODE_OF_CONDUCT.md).

## Licence

No licence has been chosen, so all rights are reserved by the owner. Third-party packages keep their own licences.
