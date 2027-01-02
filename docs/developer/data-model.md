# Data model

Clients read `notifications`, their own `conversations` and `messages`, published `events` and verified `artists`. Everything else is reached through the API.

| Collection | Key fields | Relationships | Removed when |
|---|---|---|---|
| `users/{uid}` | email, status, staffRoles, settings, pushTokens | One per account | Account deleted |
| `profiles/{uid}` | handle, displayName, bio, favourites, visibility | Same ID as user | Account deleted |
| `handles/{handle}` | uid | Keeps handles unique | Account deleted |
| `matchIndex/{uid}` | discoverable, opted-in fields, concerts | Built from profile, settings and wallet | Account deleted |
| `walletCards/{id}` | ownerUid, recordNo, eventId, memory, visibility, attendance, autographIds | Owner, event, autographs | Owner removes it, or account deleted |
| `artists/{id}` | slug, ownerUid, verified | `team/{uid}` holds permissions | Never automatically |
| `artistApplications/{id}` | uid, evidence, status, reviewNote | Becomes an artist | Applicant's account deleted |
| `events/{id}` | artistId, date, status, source | Editions, cards | Never automatically |
| `editions/{id}` | artistId, eventId, limit, issued, closed | Sessions, autographs | Never |
| `sessions/{id}` | editionId, station, secret, status | Requests | Never |
| `autographRequests/{id}` | fanUid, editionId, code, status | Becomes an autograph | Fan's account deleted |
| `autographs/{id}` | payloadJson, hash, seal, keyId, status | `history/{id}` | Never. Revoked, not erased |
| `connections/{pair}`, `blocks/{pair}`, `follows/{pair}` | members or by/target | Two people, or person and artist | Either account deleted |
| `conversations/{pair}` | members, status, preview, unread | `messages/{id}` | Text erased when its author leaves |
| `posts/{id}` | authorUid, artistId, communityId, scope, removed | `comments`, `reactions` | Author removes it, or account deleted |
| `communities/{id}` | name, memberCount | `members/{uid}` | Never automatically |
| `media/{id}` | ownerUid, purpose, alt, rights, path | File in Storage | Account deleted |
| `notifications/{id}` | uid, kind, link, read | | Account deleted |
| `reports/{id}`, `tickets/{id}` | status, subject | | Reporter's or requester's account deleted |
| `crmContacts`, `campaigns`, `calendar`, `content`, `venues`, `automations` | Defined in `resources.ts` | `history/{id}` on each | Archived, not deleted |
| `outbox`, `automationRuns` | type, status, attempts | Run per event and automation | See retention |
| `musicConnections/{uid}_{provider}` | status, account, sealed tokens, stages | `musicData` per part | Disconnected, or account deleted |
| `musicPlays/{…}` | uid, source, month, plays | Read for analytics | File deleted, or account deleted |
| `musicPrefs/{uid}`, `consentEvents/{id}` | What Match and the profile may use, and when it changed | | Account deleted |
| `offers/{id}` | price, currency, interval, unlocks, stock | Defined in `resources.ts` | Archived |
| `payments/{id}`, `refunds/{id}` | amount in cents, provider, state, receipt | Offer, earnings | Never. Kept as financial records |
| `memberships/{uid}_{kind}`, `entitlements/{payment}` | status, endsAt, sealed card code, pass | Payment | Account deleted |
| `earnings/{payment}`, `payouts/{id}`, `payoutMethods/{artist}` | amount, status, sealed details | Artist | Never |
| `financeAlerts`, `reconciliations` | kind, open, differences | Payment | Never |
| `courses/{slug}`, `courseVersions/{…}` | draft, state, liveVersion | `history/{id}` | Archived |
| `enrolments/{uid}_{slug}`, `attempts`, `submissions` | checkpoints, answers, review | Course, file | Account deleted |
| `practiceLog`, `studioSessions`, `learners`, `tutorTurns`, `portfolioItems` | The learner's own record | | Account deleted |
| `certificates/{id}` | payloadJson, seal, code, status | Learner, course | Account deleted. Otherwise revoked, not erased |
| `files/{id}`, `sounds/{id}` | type, rights, licence, path | Private file in Storage | Owner deletes, or archived |
| `cohorts`, `mentoring` | code, members; topic, when, notes | Learners, mentor | |
| `auditEvents/{id}` | actor, action, target, details, at | | Never |
| `aiUsage`, `aiBudget`, `aiDrafts` | tokens, cost, text | | `aiUsage` with the account |
| `rateLimits/{key}` | count, expiresAt | | By Firestore TTL |

A pair ID is two user IDs sorted and joined with `_`, so a relationship can exist only once.

## Indexes

`pnpm indexes` writes `firestore.indexes.json` from the same definitions that build the queries. It produces 164 composite indexes. Firestore allows 1,000 on a project with billing.

Uncapped scans are avoided: each list has a limit, and long lists use cursors.

## Retention

| Data | Recommended | Automated |
|---|---|---|
| Rate limit counters | Hours | Yes, TTL policy |
| Autographs, audit log | Indefinite | Kept |
| `outbox`, `automationRuns` | 90 days | No. Add a TTL field before they grow large |
| Read notifications | 180 days | No |
| Closed tickets and reports | 24 months | No. Agree with a lawyer |

## Deletion

Account deletion removes everything listed above for that person in one request. Autographs remain because other people rely on verifying them. They hold a random user ID that no longer leads anywhere, and the owner page shows no holder.
