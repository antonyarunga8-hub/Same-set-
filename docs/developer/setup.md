# Install and run

Audience: developers. Goal: the whole product running on your machine with synthetic data, without any cloud account.

## You need

- Node.js 22 or newer and pnpm 10 (`corepack enable`)
- Java 17 or newer, for the Firestore emulator
- About 4 GB of free memory

## Steps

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

Open `http://localhost:5273`. The fixtures command prints three accounts (fan, artist, staff) and their test password.

## What you should see

A yellow strip says this is a test environment. The fan account has concert cards, two autographs, matches and messages.

`pnpm fixtures` clears the emulators first. It only ever talks to `127.0.0.1`.

## Repository layout

| Path | Contents |
|---|---|
| `apps/web` | The app: fan, artist, staff and public pages |
| `apps/functions` | The API, automation engine and scheduler |
| `apps/desktop` | Tauri window for Windows, macOS and Linux |
| `apps/mobile` | Capacitor shells for Android and iOS |
| `packages/core` | Rules shared by all of them: roles, schemas, matching, sealing, calendar |
| `tests` | Rules, integration and browser tests, fixtures, screenshots |
| `docs` | Documentation. `docs/guides` also appears inside the app |
| `assets` | Brand files, screenshots and the marketing calendar |
| `scripts` | Emulator launcher, index generator, logo and icons, signing key |

## After changing something

- API code: run `pnpm build:functions`. The emulator reloads it.
- A field with a filter in `resources.ts`, or a new query: run `pnpm indexes`.
- The logo or an icon: change `scripts/brand/build.mjs`, then run `pnpm brand`.

See [Troubleshooting](troubleshooting.md) if something does not start.
