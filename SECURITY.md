# Security

## Reporting a vulnerability

Use **Security**, then **Report a vulnerability** on this GitHub repository. Please do not open a public issue. Include the steps and what someone could do with it. Use only your own accounts and synthetic data.

The owner has not published a response time or a reward.

## Supported versions

Only the latest commit on `main`. Nothing is deployed yet.

## How the product is protected

- Clients cannot write to the database. Rules allow four kinds of read and refuse the rest
- Staff need a role with the exact permission, and a second factor
- App Check refuses requests that do not come from the app
- Autographs are sealed with a key that is kept outside the database, and checked on every view
- Uploaded images are rebuilt, which removes location data and hidden content
- Limits on sign-up, messages, requests, uploads and AI
- Content Security Policy and other headers on every page

## Known limits

- Messages are not end-to-end encrypted
- Someone with direct database access could alter the audit log. Restrict that access
- The second factor and App Check have not been tested against a live project
- No outside security review has been done. Get one before launch

If something happens, follow the [incident procedure](docs/operations/security-incident.md).
