# Development setup

You need Node.js 22 or newer (24 for the phone apps), pnpm 10, Java 17 or newer, and about 4 GB of free memory. You do not need a cloud account.

```
pnpm install
pnpm build:functions
pnpm emulators
```

In a second terminal:

```
pnpm dev:web
```

Open `http://localhost:5273`. The app starts empty, and you can register a member straight away. To fill it with synthetic people and concerts instead, run `pnpm fixtures`. It clears the emulators first and can only reach your own computer.

## Commands

| Command | What it does |
|---|---|
| `pnpm check` | Lint, types, unit tests and a production build |
| `pnpm test:emulated` | Security rules and the API, on emulators |
| `pnpm test:e2e` | Whole journeys in a browser |
| `pnpm brand` | Draws the logo files and app icons again |
| `pnpm screenshots` | Captures every screenshot again. Needs the emulators and the web app running |
| `pnpm assets` | Writes the asset and screenshot indexes again |
| `pnpm indexes` | Writes the Firestore index file again |

More: [Setup in detail](developer/setup.md) · [Environment variables](developer/environment.md) · [Troubleshooting](developer/troubleshooting.md) · [Contributing](../CONTRIBUTING.md)
