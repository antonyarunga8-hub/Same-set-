# Testing

| Suite | Command | Covers |
|---|---|---|
| Unit | `pnpm test` | Matching, roles, sealing format, calendar, conditions |
| Rules and integration | `pnpm test:emulated` | Security rules, and the real API on emulators: permissions, signing, tampering, privacy, automation, moderation, deletion |
| Browser | `pnpm test:e2e` | Whole journeys in Chromium against the running app |
| Screenshots | `pnpm screenshots` | Opens every main page on a computer and a phone, fails on script errors, failed loads and sideways scrolling, and captures `assets/screenshots` |

All of them use synthetic people on `example.test` addresses and the project ID `demo-same-set`, which Firebase will not connect to a real project.

## First time

`pnpm --filter @same-set/tests exec playwright install chromium`

## What is not covered

- Staff second factor and App Check, which the emulator cannot enforce
- Push delivery, live AI and live Ticketmaster, which need keys
- Safari, Firefox and real phones
- Load

## Writing a test

Test the person who must be refused, not only the one who is allowed. Use `createUser`, `makeArtist`, `station` and `joinAndSign` from `tests/helpers.ts`.
