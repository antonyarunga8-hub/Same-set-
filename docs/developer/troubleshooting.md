# Troubleshooting

| Problem | Cause and fix |
|---|---|
| `Cannot determine backend specification. Timeout` | Loading the API took too long. `scripts/emulators.mjs` already allows 90 seconds. Close heavy programs |
| `Zone Allocation failed` or `Failed to load function` | The machine is out of memory. The emulators need about 4 GB free |
| Each request fails while the API starts | Do not poll quickly. Every request that times out starts another worker. Send one request and wait |
| `Port 8180 is not open` | Another emulator is running. Stop it, or change the port in `firebase.json` and `apps/web/src/lib.ts` |
| `The query requires an index` | Add it to `scripts/indexes.ts`, run `pnpm indexes`, deploy Firestore. The emulator does not warn about this |
| Firebase CLI cannot find the Functions SDK | Run `pnpm build:functions`. It links the packages beside the bundle |
| Java version error | firebase-tools 14 needs Java 17. Version 15 needs Java 21 |
| Sign-in works but the API says 401 in production | App Check is not registered for this address |
| Staff pages say to turn on two-step verification | Working as intended. Enrol, then sign in again |
| Autograph signing says it is not configured | `AUTOGRAPH_SIGNING_KEY` is not set |
