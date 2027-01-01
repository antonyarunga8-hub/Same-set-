# Security incident procedure

Use this if an account was taken over, data was exposed, an autograph shows as altered, or a key leaked.

## First hour

1. Tell a Super Administrator. They lead, and keep a written timeline.
2. Limit the damage:

| Incident | Action |
|---|---|
| Member or artist account taken over | Suspend it in Admin. Sessions end at once |
| Staff account taken over | Suspend it, remove its roles, read its audit entries |
| A key leaked | Disable that version in Secret Manager. Set a new one. Deploy |
| Signing key leaked | See below |
| Autograph shows as altered | Do not edit it. Copy the record and find who had database access |

3. Save evidence: export logs and audit entries before anything expires.

## If the signing key leaked

Assume someone can create genuine-looking seals from that moment.

1. Stop signing: disable the secret version.
2. Create a new key and deploy, keeping the old public key in `AUTOGRAPH_PREVIOUS_PUBLIC_KEYS`.
3. A forged seal is useless unless its record is in our database, because checks read our record. List records added since the leak and compare them with `autograph.issue` in the audit log.
4. Revoke anything without a matching audit entry, with a clear reason.

## First days

- Work out whose data was affected. Many laws, including GDPR and Kenya's Data Protection Act, require telling the regulator within 72 hours. Call a lawyer early.
- Tell affected people plainly: what happened, what it means, what to do.

## Afterwards

Write down what happened, why, and what changes, without blaming a person. Add a test that would have caught it.

## Contacts

Fill in before launch: incident lead, lawyer, regulator, Google Cloud support plan.
