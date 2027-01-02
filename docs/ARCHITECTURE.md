# Architecture

The short version. The full one, with code locations, is in [developer/architecture.md](developer/architecture.md).

```mermaid
flowchart LR
  C["Web, desktop, phone"] -->|"HTTPS, ID token, App Check"| A["API on Cloud Functions"]
  A --> D[("Firestore and Storage")]
  D -->|"own notifications and conversations only"| C
  A --> O["Outbox"]
  O --> E["Automation engine"]
  S["Scheduler, every 5 minutes"] --> E
  E --> D
  A -.->|"optional"| AI["Claude"]
  A -.->|"optional"| T["Ticketmaster"]
```

## The rules it is built on

1. **Clients never write to the database.** Every change goes through the API, which checks who is asking, what they may do, and what they sent.
2. **One set of rules.** Roles, input schemas, matching and sealing live in `packages/core`, and both the app and the API use them.
3. **Autographs are sealed outside the database.** The signing key is a secret. Editing a stored record breaks its seal, and the public page says so.
4. **Follow-up work goes through an outbox.** It can be retried without doing the same thing twice.
5. **Optional services fail honestly.** Without a key, AI and ticket import say they are not connected.

## Technology

| Layer | Used |
|---|---|
| App | React 19, Vite 8, Tailwind CSS 4, TanStack Query, React Router |
| API | Express 5 on Cloud Functions (2nd generation), Node 22, zod |
| Data and sign-in | Firestore, Cloud Storage, Firebase Auth, App Check, Cloud Messaging |
| AI | Claude through the Anthropic SDK, optional |
| Desktop and phone | Tauri 2, Capacitor 9 |
| Tests | Vitest, Firebase emulators, Playwright |

More: [Data model](developer/data-model.md) · [API](developer/api.md) · [Security rules](developer/security-rules.md) · [Decisions and their costs](decisions/README.md)
