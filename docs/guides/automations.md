# Set up automations

Audience: Staff

An automation waits for something to happen, checks conditions, then acts.

![Automation runs](../../assets/screenshots/test-fixtures/admin/automation-runs.jpg)
*Test environment. The people, artists and events shown are synthetic.*

## Before you start

You need **Operations Manager**, **Platform Administrator** or **Super Administrator**.

## Install the standard set

Open **Automations**, then **Install standard set**. You get ten, covering artist applications, studio opening, event launches, memories, autograph delivery, shared concerts, welcome, ticket routing, scheduled content and target alerts.

## Make your own

1. Choose **New automation** and pick **When**.
2. Add conditions as a JSON list, or leave `[]`:

```
[{ "field": "source", "op": "neq", "value": "community" }]
```

3. Add actions as a JSON list:

```
[{ "type": "notify_role", "role": "support_agent", "title": "New ticket", "body": "{{subject}}", "link": "/admin/r/tickets" }]
```

4. Tick **Enabled** and save.

Operators: `eq`, `neq`, `gte`, `lte`, `contains`, `exists`. Actions: `notify_subject`, `notify_attendees`, `notify_role`, `create_ticket`, `assign_ticket`, `create_crm_contact`, `create_campaign_draft`, `schedule_content`, `suggest_connection`.

## What you should see

Open **Automation runs**. Each run shows the result of every action. A failed run tries again up to four times with growing gaps. An action that already worked is not repeated.

## If something goes wrong

- **Failed.** Read the error, fix the cause, choose **Retry**.
- **It ran but did nothing.** Its conditions were not met, or the member turned that notification off.
- **Everything is late.** Choose **Run scheduler now**. If that works, check the scheduler in Google Cloud.

## Limits

Automations can notify, organise and draft. They cannot publish unapproved content, post to social networks, email people or spend money. Notifications marked promotional reach only members who agreed to marketing.
