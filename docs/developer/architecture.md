# Architecture

## Stack

| Layer | Technology |
|---|---|
| Interface | React 19, Vite, Tailwind CSS 4, TanStack Query, React Router |
| API | Express 5 on Cloud Functions (2nd generation), Node 22, TypeScript, zod |
| Data | Firestore, Cloud Storage |
| Identity | Firebase Auth with email and authenticator-app second factor, App Check |
| Realtime | Firestore listeners, for notifications and messages only |
| Push | Firebase Cloud Messaging |
| AI | Claude through the Anthropic SDK, behind a provider interface |
| Shells | Tauri 2, Capacitor 9 |
| Tests | Vitest, Firebase emulators, Playwright |

## Shape

```
Browser, desktop, phone
   |  HTTPS + ID token + App Check token
   v
API (Cloud Functions)  ->  Firestore, Storage
   |                        ^        |
   |  outbox event          |        | live reads: own notifications,
   v                        |        | own conversations only
Automation engine ----------+        v
   ^                              Client
   |  every 5 minutes
Scheduler
```

## A request, step by step

1. App Check confirms the request comes from our app (production).
2. The ID token is verified, with a revocation check. Suspended accounts stop here.
3. The route validates the body with a zod schema from `packages/core`.
4. Access is checked: owner, connection, artist permission or staff permission.
5. Changes run in a transaction where two people could race, such as edition limits.
6. Privileged actions are added to `auditEvents`.
7. An event goes to `outbox` if other work should follow.

## Issuing an autograph

1. The artist opens a session. The server returns a token that changes every 30 seconds.
2. The fan scans it. The server checks the token and creates a request with a 4-character code.
3. The signer types the code and signs. Strokes are stored as vectors in a 600 by 240 box.
4. In one transaction the server checks the permission, the code, and the edition limit, then takes the next number, seals the record and adds it to the fan's card.

On every view the server recomputes the hash and checks the seal. Facts on the page come from the sealed bytes, not from editable fields beside them.

## Code map

| File | Job |
|---|---|
| `apps/functions/src/lib.ts` | Identity, permissions, limits, audit, notifications |
| `apps/functions/src/signing.ts` | Keys, seals, station tokens |
| `apps/functions/src/engine.ts` | Automations, scheduler, match index |
| `apps/functions/src/ai.ts` | Provider interface, budget, usage |
| `apps/functions/src/routes/*` | One file per area |
| `packages/core/src/rbac.ts` | Roles and permissions |
| `packages/core/src/compat.ts` | Matching |
| `packages/core/src/integrity.ts` | Canonical form and authenticity classes |
