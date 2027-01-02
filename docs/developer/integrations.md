# Integrations

| Service | Used for | Status in this repository |
|---|---|---|
| Firebase | Everything core | Runs on emulators. Needs a project |
| Claude API | Conversation ideas, marketing drafts | Implemented. Needs a key. Not called with a live key yet |
| Ticketmaster Discovery | Staff import events as drafts | Implemented. Needs a key and acceptance of their terms. Not called with a live key yet |
| Firebase Cloud Messaging | Web push | Implemented. Needs a VAPID key. Not tested with a live project |
| reCAPTCHA Enterprise | App Check | Implemented. Needs a site key |
| Social networks, email, advertising | | Not integrated, on purpose. People publish by hand after approval |
| [Spotify Web API](#spotify) | Members see their own top artists, songs and plays | Implemented. Needs keys and, for more than five members, Spotify's approval |
| [Apple Music](#apple-music) | Library, heavy rotation, recent plays | Implemented. Needs a paid Apple Developer account |
| ShazamKit | Recognising songs in native apps | **Not built.** There is no web version and no history. Members can import their Shazam file |
| [Paystack](#paystack) | Visa, Mastercard, Airtel Money | Implemented. Needs a business account |
| [M-Pesa Daraja](#m-pesa) | Phone prompts | Implemented. Needs Safaricom's approval to go live |
| [PayPal](#paypal) | US dollar payments | Implemented. Needs a business account that may receive money |
| Apple Pay | Through Paystack's page | Nothing to build. Availability for a Kenyan business is unconfirmed |
| Payoneer | Artist payouts | Recorded by hand. Its payout API needs a partner agreement |

Every music and payment provider has been tested against local stand-ins that copy the documented answers, good and bad. **None has been called with real keys.**

## Ticketmaster

1. Get a key from their developer site and read the display rules.
2. `firebase functions:secrets:set TICKETMASTER_API_KEY`, set `USE_TICKETMASTER_SECRET=true`, deploy.
3. In Admin, Events, choose **Import from partner**.

Imported events are drafts marked as partner listings. Importing twice does not duplicate them.

## Spotify

Checked against Spotify's documents on 2 January 2027.

1. Create an app in the Spotify dashboard. Add the redirect address. Spotify refuses `localhost`, so use `http://127.0.0.1:5273/app/music/spotify` for development.
2. Set the client ID, redirect address and secret, and `USE_SPOTIFY_SECRET=true`.

| Rule | How we keep it |
|---|---|
| No analysis, listening metrics or profiling (Developer Policy III.13) | `derive: false` in `packages/core/src/music.ts`. Tests prove the data never reaches analytics or Match |
| No AI training or input (III.14) | Never sent to AI |
| Delete within 5 days of disconnecting | Deleted at once |
| Show Spotify's marks and link back | Links are there. **Add the official logo from Spotify's brand kit before launch.** We do not redraw it |
| No charge for Spotify features | Connecting is free |
| Development mode allows the owner and five members, and needs Premium | Apply for more before launch |

A new version of the policy takes effect on 7 January 2027. Read it before launch.

## Apple Music

1. In the Apple Developer account, create a MusicKit identifier and key.
2. Set `APPLE_TEAM_ID`, `APPLE_MUSIC_KEY_ID`, the secret, and `USE_APPLE_MUSIC_SECRET=true`.

The server signs a short-lived token. MusicKit, loaded from Apple, asks the member. Their token is stored encrypted. Apple gives no play counts and no times.

## Paystack

1. Open a business account and switch on the channels you want.
2. Set `PAYSTACK_SECRET_KEY` and `USE_PAYSTACK_SECRET=true`. A test key cannot take real money.
3. Add the webhook `https://your-domain/api/public/hooks/paystack`.

Only cards can renew. Paystack does not document mobile money refunds, so a failure raises a finance alert.

## M-Pesa

1. Create a Daraja app. In the sandbox, use the shortcode and passkey Safaricom publishes.
2. Set the values and `USE_MPESA_SECRET=true`. `PUBLIC_ORIGIN` must be reachable from the internet.
3. Ask Safaricom to go live, then set `MPESA_LIVE=true`.

Safaricom does not sign its answers, so each callback address holds a code only our server can make, and we still ask Safaricom for the result. Refunds need a separate approval we do not have, so a person sends them.

## PayPal

1. Create an app, set the values and `USE_PAYPAL_SECRET=true`.
2. Add the webhook `https://your-domain/api/public/hooks/paypal`, and set `PAYPAL_WEBHOOK_ID`.

PayPal does not support Kenyan shillings. Confirm that your business account can receive payments in its country.

## One rule for money

A payment succeeds only when our server asks the provider, and the answer matches the amount and currency. A browser or a webhook can only prompt us to ask. See `settle()` in `apps/functions/src/pay.ts`.

## Adding an integration

Keep the key in Secret Manager, make the call from `apps/functions`, set a timeout, return a `503 not_configured` without a key, and test both paths.
