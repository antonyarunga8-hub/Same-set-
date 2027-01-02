# Completion ledger

What is finished, what is not, and how we know. Update this file with every release.

**Done** means built and covered by a test that ran and passed. **Built** means the code exists, but the check named beside it has not been run. **Prepared** means configuration only.

## Product

| Area | State | Evidence or what is missing |
|---|---|---|
| Registration, profile, settings, export, deletion | Done | Integration tests |
| Concert wallet, memories, privacy levels | Done | Integration tests |
| Editions, signing tables, remote requests, issuing | Done | Integration tests, including expired codes, wrong codes and edition limits |
| Sealing, verification, tamper detection, revocation, correction | Done | Unit and integration tests |
| Artist application, verification, team permissions | Done | Integration tests |
| Matching with true reasons | Done | Unit and integration tests |
| Connections, blocks, messages, posts, comments, communities, reports | Done | Integration and rules tests |
| Concert listings and their sources | Done | Integration tests |
| Ticketmaster import | Built | Never called with a real key |
| Relationships, content, campaigns, calendar, venues, tickets | Done | Integration tests |
| Automations: retries, no repeated actions, scheduling | Done | Integration tests |
| Nine staff roles, permissions, audit log | Done | Unit and integration tests |
| Staff second factor, App Check | Built | The emulators cannot enforce them. Test on a live project |
| AI conversation ideas and marketing drafts | Built | Only the "not connected" path is tested |
| Push notifications | Built | Needs a live project |
| Interface for all of the above | Done for the main journeys | Nine browser journeys, listed in `tests/e2e`. Smaller screens and settings are typechecked and viewed, not all tested |

## Quality

Checked on 2 January 2027, on GitHub's machines. The [Actions page](https://github.com/antonyarunga8-hub/Same-set-/actions) has the newest results.

| Check | State |
|---|---|
| Unit tests | 20 of 20 passed |
| Security rules and API tests | 64 of 64 passed. Also passed locally |
| Browser journeys, Chromium | 9 of 9 passed. Locally, the last full run stopped at the signing table when a request hung. The app now times out such requests and no longer waits for them |
| Lint, types, production build, deployment files, secret scan | Passed |
| Known vulnerabilities in shipped packages | None high. One moderate: `uuid` inside `firebase-admin`, in a function we do not call. Update when Google does |
| Screenshots | 104 captured from the running app in its real empty state (15 are also copied into the featured and mobile folders), and 32 for the guides with test data. Every main page is opened on a computer and a phone and fails the run if it scrolls sideways, breaks or does not load. Passed |
| Logo and icons | Done. 15 versions as vector SVG and PNG, in the web app, the desktop icons and the phone projects. No trademark search |
| Load, Safari, Firefox, real devices, assistive technology | Not done |
| Outside security review | Not done |

## Platforms

| Platform | State |
|---|---|
| Web and PWA | Built and tested in Chromium |
| Linux | Compiles and packages in GitHub Actions. Opens there and shows the homepage. Unsigned, and nobody has used it |
| Windows, macOS | Compile and package in GitHub Actions. Unsigned. Nobody has opened the installed apps |
| Android | Debug app compiles in GitHub Actions. Never run on a phone or emulator |
| iOS | Compiles for the simulator in GitHub Actions, unsigned. Never run |

## Delivery

| Item | State |
|---|---|
| Documentation | Written. Legal pages are drafts that need a lawyer |
| CI | Running and passing |
| Deployment | Not done. Needs a Firebase project on a paid plan |
| Licence | Not chosen by the owner |
| Repository description and topics | Done |
| Default branch | Still `build/v0.1`, kept equal to `main`. The owner can switch it to `main` in the repository settings |

## Open items, in order

1. Create a staging project and test the second factor, App Check, push and indexes
2. Add an AI key and a Ticketmaster key, and review real output
3. Install and use the desktop and phone apps, then sign them
4. Test on Safari, Firefox and with assistive technology
5. Get a legal review and an outside security review
6. Automate retention for `outbox`, `automationRuns` and old notifications
