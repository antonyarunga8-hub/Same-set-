# Deployment

Nothing in this repository has been deployed. These are the steps for the first time.

## You need

- A Firebase project on the Blaze plan. This can cost money, so the owner must decide. Set a budget alert first
- The Firebase CLI signed in, and Owner or Editor on the project

## First deployment

1. Create `.firebaserc`: `{ "projects": { "default": "your-project-id" } }`
2. In the Firebase console, turn on Email/Password sign-in, upgrade to Identity Platform, and allow authenticator-app multi-factor.
3. Create Firestore in Native mode in `eur3` or `europe-west1`, and the default Storage bucket.
4. Register a web app. Fill in `apps/web/.env.production.local`.
5. Register the app in App Check with reCAPTCHA Enterprise.
6. Set the server settings and `AUTOGRAPH_SIGNING_KEY`. See [Environment variables](environment.md). Keep an offline copy of the key in a safe place: losing it means new signatures need a new key.
7. Build and deploy:

```
pnpm install --frozen-lockfile
pnpm check
firebase deploy --only firestore,storage
firebase deploy --only functions,hosting
```

8. Register your own account in the app, then make it the first administrator:

```
cd apps/functions
node scripts/grant-super-admin.mjs your-project-id you@your-domain
```

9. Turn on two-step verification, sign in again and open Admin. Install the standard automations.

## Check it

- `/api/health` answers
- `/api/verify-keys` lists one key
- A request without an App Check token gets 401
- Admin refuses you before the second factor and accepts you after
- Issue a test autograph, verify it, revoke it

## Going back

Hosting: **Release history** in the console, then roll back. Functions: check out the previous commit, build and deploy. Rules: same. Data changes are not undone by any of these.
