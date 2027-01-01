# Errors and logging

## For people

Every error has a sentence that says what happened and what to do. Unexpected ones show an 8-character reference to quote to support.

## For developers

- Throw with `fail(status, message, code)`. Anything else becomes a 500 with a reference.
- Find a reference in Cloud Logging: search `jsonPayload.ref="abcd1234"`.
- Never log tokens, message text, emails or AI prompts.

## Audit log

`audit(actor, action, target, details)` records privileged actions. It is separate from logs, kept indefinitely, and readable under Admin, Audit log. No route changes or removes entries. Someone with direct database access still could, so limit Google Cloud IAM access and export the log if you need stronger proof.

## Alerts worth creating

| Signal | Suggested threshold |
|---|---|
| `unhandled` errors from `api` | More than 5 in 5 minutes |
| `automationRuns` with status `dead` | Any |
| `scheduler` has not run | 15 minutes |
| A verification result of `tampered` | Any. Treat as an incident |
