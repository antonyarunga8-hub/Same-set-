# Integrations

| Service | Used for | Status in this repository |
|---|---|---|
| Firebase | Everything core | Runs on emulators. Needs a project |
| Claude API | Conversation ideas, marketing drafts | Implemented. Needs a key. Not called with a live key yet |
| Ticketmaster Discovery | Staff import events as drafts | Implemented. Needs a key and acceptance of their terms. Not called with a live key yet |
| Firebase Cloud Messaging | Web push | Implemented. Needs a VAPID key. Not tested with a live project |
| reCAPTCHA Enterprise | App Check | Implemented. Needs a site key |
| Social networks, email, advertising | | Not integrated, on purpose. People publish by hand after approval |
| Payments | | Not built. None was authorised |

## Ticketmaster

1. Get a key from their developer site and read the display rules.
2. `firebase functions:secrets:set TICKETMASTER_API_KEY`, set `USE_TICKETMASTER_SECRET=true`, deploy.
3. In Admin, Events, choose **Import from partner**.

Imported events are drafts marked as partner listings. Importing twice does not duplicate them.

## Adding an integration

Keep the key in Secret Manager, make the call from `apps/functions`, set a timeout, return a `503 not_configured` without a key, and test both paths.
