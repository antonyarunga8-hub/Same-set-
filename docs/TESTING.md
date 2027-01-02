# Testing

| Suite | Command | Last result |
|---|---|---|
| Lint, types, production build | `pnpm check` | Passed |
| Unit tests: matching, roles, sealing, calendar, conditions | `pnpm test` | 20 of 20 passed |
| Security rules and the API, on emulators | `pnpm test:emulated` | 64 of 64 passed |
| Whole journeys in Chromium | `pnpm test:e2e` | 9 of 9 passed |
| Every main screen, on a computer and a phone: script errors, failed loads, sideways scrolling | `pnpm screenshots` | Passed |
| Secrets in the history, known vulnerabilities, deployment files | CI only | Passed. One moderate advisory, explained in the [ledger](product/completion-ledger.md) |
| Desktop and phone builds | The **Platforms** workflow | All five compile |

Results are from 2 January 2027, on GitHub's machines. The [Actions page](https://github.com/antonyarunga8-hub/Same-set-/actions) has the newest ones.

## Not tested

Safari, Firefox, real phones, screen readers, many people at once, live AI, live ticket import, push notifications, the staff second factor, App Check.

## Test data

Tests use made-up people on `example.test` addresses, in a project called `demo-same-set` that Firebase cannot connect to anything real. They run on your own computer or on a temporary GitHub machine, and the app shows a yellow strip the whole time.

More: [Testing in detail](developer/testing.md) · [CI/CD](developer/ci-cd.md)
