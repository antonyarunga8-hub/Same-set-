# Deployment

**Same Set has not been deployed.** There is no public site.

A first deployment needs:

| Needed | Who decides |
|---|---|
| A Firebase project on the Blaze plan, which can cost money. Set a budget alert first | The owner |
| A signing key for autographs, stored as a secret, with an offline copy | The owner |
| App Check and the staff second factor turned on, and tested | Developers |
| Reviewed privacy policy and terms | A lawyer |
| Optional keys for Claude and Ticketmaster | The owner |
| Optional accounts with Spotify, Apple, Paystack, Safaricom and PayPal. See [integrations](developer/integrations.md) | The owner |
| Malware scanning before the public can upload audio | Developers |

Follow the [step-by-step deployment](developer/deployment.md), with [every setting explained](developer/environment.md). It includes how to check the result and how to go back. [CI/CD](developer/ci-cd.md) explains how to deploy from GitHub later without storing a service account key.

Set `VITE_PUBLIC_ORIGIN` before you build. Sharing sites need it to find the preview picture.
