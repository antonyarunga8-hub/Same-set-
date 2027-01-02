# Testing

| Suite | Command | Last result |
|---|---|---|
| Lint, types, production build | `pnpm check` | Passed |
| Unit tests: matching, roles, sealing, analytics, money, courses, audio analysis | `pnpm test` | 64 of 64 passed |
| Security rules and the API, on emulators | `pnpm test:emulated` | 92 of 92 passed |
| Whole journeys, accessibility checks and real sound, in Chromium | `pnpm test:e2e` | 27 of 27 passed |
| Every main screen, on a computer and a phone: script errors, failed loads, sideways scrolling | `pnpm screenshots` | Passed |
| Secrets in the history, known vulnerabilities, deployment files | CI only | Passed. One moderate advisory, explained in the [ledger](product/completion-ledger.md) |
| Desktop and phone builds | The **Platforms** workflow | All five compile |

Results are from 2 January 2027, on GitHub's machines. The [Actions page](https://github.com/antonyarunga8-hub/Same-set-/actions) has the newest ones.

## Not tested

Safari, Firefox, real phones, screen readers, DJ hardware, many people at once, a real or sandbox account with Spotify, Apple, Paystack, Safaricom or PayPal, live AI, live ticket import, push notifications, the staff second factor, App Check.

## Music and payment companies

`tests/providers.ts` runs a small server on your own computer that gives the answers those companies document, including refusals, delays and wrong amounts. It proves how Same Set behaves. It does not prove that the companies accept our requests. Test in each company's sandbox before launch.

## Test data

Tests use made-up people on `example.test` addresses, in a project called `demo-same-set` that Firebase cannot connect to anything real. They run on your own computer or on a temporary GitHub machine, and the app shows a yellow strip the whole time.

More: [Testing in detail](developer/testing.md) · [CI/CD](developer/ci-cd.md)
