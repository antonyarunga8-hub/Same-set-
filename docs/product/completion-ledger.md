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
| Interface for all of the above | Built | Typechecks, lints and builds. See "Browser journeys" below |

## Quality

| Check | State |
|---|---|
| Unit tests | 20 passed locally |
| Security rules tests | 15 passed locally |
| Rules and integration together | 61 passed locally, twice in a row, before the later changes listed in "Open items" |
| Lint and types | Clean locally |
| Browser journeys | Written. Not run to completion yet |
| Screenshots | Capture script written. Not run yet |
| Load, Safari, Firefox, real devices, assistive technology | Not done |
| Outside security review | Not done |

## Platforms

| Platform | State |
|---|---|
| Web and PWA | Built |
| Windows | Prepared, not compiled |
| macOS, Linux | Prepared, not compiled |
| Android, iOS | Prepared, not compiled |

## Delivery

| Item | State |
|---|---|
| Documentation | Written. Legal pages are drafts that need a lawyer |
| CI | Written. See the Actions tab for results |
| Deployment | Not done. Needs a Firebase project on a paid plan |
| Licence | Not chosen by the owner |
| Repository description and topics | Need the owner's GitHub sign-in |

## Open items, in order

1. Run the browser journeys and fix what they find
2. Run the integration suite again. Since the last full pass: cross-origin access for the shells, blank message previews after account deletion, the fan's code removed from the signer's queue, and the verification withdrawal list
3. Capture the screenshots
4. Compile the Windows app
5. Create a staging project and test the second factor, App Check, push and indexes
6. Automate retention for `outbox`, `automationRuns` and old notifications
7. Compile the phone apps
