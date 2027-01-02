# Administration handbook

Audience: Staff

How the admin area works, who can do what, and the daily routine.

![The admin overview](../../assets/screenshots/test-fixtures/admin/admin-overview.jpg)
*Test environment. The people, artists and events shown are synthetic.*

## Before you start

- A Same Set account with a staff role
- Two-step verification turned on under **Settings**. Without it the server refuses every admin request in production

## Roles

| Role | Main responsibility |
|---|---|
| Super Administrator | Everything, including roles. Keep to two or three people |
| Platform Administrator | Members, verification, events, autographs, automations, audit |
| Operations Manager | Events, support, relationships, automations |
| Artist Manager | Verification, autograph oversight, artist relationships |
| Marketing Manager | Campaigns and content, including approval |
| Content Editor | Drafts, media and the calendar. Cannot publish |
| Support Agent | Tickets, and reading contacts and members |
| Moderator | Reports and suspensions through reports |
| Analyst | Read-only figures and contacts |
| Finance Viewer, Finance Manager | Payments. See the [finance handbook](finance-handbook.md) |
| Academy Editor, Reviewer, Instructor, Mentor, Administrator | Courses and learners. See [Teach in the Academy](academy-instructors.md) |

The server checks every request. Hiding a menu is never the protection.

## Give someone a role

1. Open **People and roles** and search for them.
2. Choose **Roles**, tick what they need, and save.

You cannot change your own roles, and the last Super Administrator cannot be removed.

## Daily routine

1. **Overview**: look at open reports, open tickets, waiting applications and failed automations.
2. **Moderation**: oldest first. Aim to answer within a day.
3. **Support**: answer, then set a status.
4. **Artist verification**: see [How artist verification works](artist-verification.md).
5. **Automation runs**: retry or investigate anything marked Failed.
6. **Music connections**: see whether Spotify and Apple Music are answering. It shows failures and consent changes, never what anyone listens to.
7. **Payments**: alerts first, then refunds and payouts. Finance roles only.
8. **Teaching**: work waiting for review. Oldest first.

## What you should see

Figures on Overview are counted from records when the page loads. None are estimated.

## If something goes wrong

- **"Turn on two-step verification."** Set it up in **Settings**, sign out and sign in again.
- **A section is missing.** Your role does not include it. Ask a Super Administrator.

## Security

Privileged actions are written to the audit log with your name. Review the list of staff every quarter and remove people who have left the same day.
