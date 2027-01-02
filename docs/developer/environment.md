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
| `PUBLIC_ORIGIN` | none | The public address. Payments return here, and M-Pesa sends its answers here |
| `WEB_ORIGINS` | empty | Extra addresses that may call the API from a browser, for the shells |
| `SPOTIFY_CLIENT_ID`, `SPOTIFY_REDIRECT_URI` | empty | The address must end in `/app/music/spotify` and match Spotify's dashboard exactly |
| `APPLE_TEAM_ID`, `APPLE_MUSIC_KEY_ID` | empty | From the Apple Developer account |
| `MPESA_CONSUMER_KEY`, `MPESA_SHORTCODE`, `MPESA_TILL` | empty | From Safaricom Daraja. Set the till only for Buy Goods |
| `PAYPAL_CLIENT_ID`, `PAYPAL_WEBHOOK_ID` | empty | From the PayPal developer dashboard |
| `MPESA_LIVE`, `PAYPAL_LIVE` | `false` | `true` moves from the provider's test system to real money |
| `USE_SPOTIFY_SECRET`, `USE_APPLE_MUSIC_SECRET`, `USE_PAYSTACK_SECRET`, `USE_PAYSTACK_WEBHOOK_SECRET`, `USE_MPESA_SECRET`, `USE_PAYPAL_SECRET` | `false` | Set each to `true` once its secrets exist |

## Secrets

Stored in Google Secret Manager.

```
node scripts/new-signing-key.mjs | firebase functions:secrets:set AUTOGRAPH_SIGNING_KEY --data-file -
firebase functions:secrets:set ANTHROPIC_API_KEY
firebase functions:secrets:set TICKETMASTER_API_KEY
node -e "process.stdout.write(require('crypto').randomBytes(32).toString('base64'))" | firebase functions:secrets:set TOKEN_ENCRYPTION_KEY --data-file -
firebase functions:secrets:set SPOTIFY_CLIENT_SECRET
firebase functions:secrets:set APPLE_MUSIC_PRIVATE_KEY
firebase functions:secrets:set PAYSTACK_SECRET_KEY
firebase functions:secrets:set PAYSTACK_WEBHOOK_SECRET
firebase functions:secrets:set MPESA_CONSUMER_SECRET
firebase functions:secrets:set MPESA_PASSKEY
firebase functions:secrets:set PAYPAL_CLIENT_SECRET
```

Set only the ones you use. `APPLE_MUSIC_PRIVATE_KEY` is the `.p8` file in base64.

`TOKEN_ENCRYPTION_KEY` locks music tokens, saved card codes and payout details. If it is lost or changed, members must connect their music again, renewals need a new payment, and artists must enter payout details again.

`AUTOGRAPH_SIGNING_KEY` is the most valuable secret in the system. Whoever holds it can forge autographs. Give access to the functions service account and nobody else.

## Rotating the signing key

1. Copy the current public key from `/api/verify-keys` into `AUTOGRAPH_PREVIOUS_PUBLIC_KEYS`.
2. Set the new secret and deploy.
3. Check that an old autograph and a new one both verify.

Skipping step 1 makes every old autograph fail its check until the key is added back.
