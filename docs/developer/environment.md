# Environment variables

Never commit a filled-in file. `.gitignore` blocks `.env` files, keys and Firebase service files.

## Web app

Put these in `apps/web/.env.production.local`. They are public: anyone can read them in the browser. Access is protected by the API, the rules and App Check, not by hiding them.

| Name | Needed | Purpose |
|---|---|---|
| `VITE_FIREBASE_API_KEY`, `_AUTH_DOMAIN`, `_PROJECT_ID`, `_MESSAGING_SENDER_ID`, `_APP_ID` | Yes | From Firebase console, project settings |
| `VITE_RECAPTCHA_ENTERPRISE_KEY` | Yes in production | App Check |
| `VITE_FIREBASE_VAPID_KEY` | For push | Web push certificate |
| `VITE_PUBLIC_ORIGIN` | For shells | The public address used in shared links |
| `VITE_API_ORIGIN` | For shells | Where the API is |
| `VITE_USE_EMULATORS` | Development only | `true` uses local emulators and shows the test strip |

## Server settings

Put these in `apps/functions/.env.<project-id>`. They are copied into the deployment when you build.

| Name | Default | Purpose |
|---|---|---|
| `REQUIRE_STAFF_MFA` | `true` | Refuse staff requests without a second factor |
| `ENFORCE_APP_CHECK` | `true` | Refuse requests without an App Check token |
| `AI_PROVIDER`, `AI_MODEL` | `anthropic`, `claude-opus-5-6` | Which AI |
| `AI_MONTHLY_BUDGET_USD` | `20` | AI stops when this is spent |
| `AI_INPUT_USD_PER_MTOK`, `AI_OUTPUT_USD_PER_MTOK` | `4`, `20` | Prices used for the budget. Update when prices change |
| `AUTOGRAPH_PREVIOUS_PUBLIC_KEYS` | empty | Old public keys, comma separated, after a rotation |
| `USE_AI_SECRET`, `USE_TICKETMASTER_SECRET` | `false` | Set to `true` once the secret exists |

## Secrets

Stored in Google Secret Manager.

```
node scripts/new-signing-key.mjs | firebase functions:secrets:set AUTOGRAPH_SIGNING_KEY --data-file -
firebase functions:secrets:set ANTHROPIC_API_KEY
firebase functions:secrets:set TICKETMASTER_API_KEY
```

`AUTOGRAPH_SIGNING_KEY` is the most valuable secret in the system. Whoever holds it can forge autographs. Give access to the functions service account and nobody else.

## Rotating the signing key

1. Copy the current public key from `/api/verify-keys` into `AUTOGRAPH_PREVIOUS_PUBLIC_KEYS`.
2. Set the new secret and deploy.
3. Check that an old autograph and a new one both verify.

Skipping step 1 makes every old autograph fail its check until the key is added back.
