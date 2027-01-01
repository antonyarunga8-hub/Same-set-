# API

Base path `/api`. Requests and responses are JSON, except images, CSV and calendar files.

## Calling it

- `Authorization: Bearer <Firebase ID token>` for anything that is not public
- `X-Firebase-AppCheck: <token>` in production
- `Content-Type: application/json` for any request with a body

Errors look like `{ "error": "A sentence for people", "code": "a_code_for_programs" }`.

| Status | Meaning |
|---|---|
| 400 | The input is not valid |
| 401 | Sign in, or sign in again (`recent_login`) |
| 403 | Signed in, but not allowed |
| 404 | Not there, or you may not know it is there |
| 409 | Conflicts with the current state |
| 429 | Too many. Wait |
| 503 | A feature is not configured (`ai_unconfigured`, `not_configured`) or out of budget |

## Public

| Method and path | Does |
|---|---|
| `GET /health` | Is the service up |
| `GET /public/events` | List. `q`, `when=past`, `source`, `after` |
| `GET /public/events/:id` | One event |
| `GET /public/artists`, `/public/artists/:slug` | Verified artists |
| `GET /public/content?types=`, `/public/content/:slug` | Published content |
| `GET /verify/:id` | Verify an autograph |
| `GET /verify-keys` | Ed25519 public keys by key ID |
| `GET /cards/:id` | A card, if the caller may see it |
| `GET /media/:id` | An image, if the caller may see it |

## Account

`POST /me/register`, `GET /me`, `PUT /me/profile`, `PUT /me/settings`, `POST /me/push-token`, `POST /me/notifications/read`, `GET /me/export`, `DELETE /me`, `GET /people/:handle`, `GET|POST /tickets`

## Wallet

`GET|POST /wallet`, `PUT|DELETE /wallet/:id`, `POST /media`, `POST /events/submit`

## Autographs

| Method and path | Does |
|---|---|
| `POST /artists/apply` | Apply for verification |
| `GET /studio/:artistId` | Studio overview |
| `POST /studio/:artistId/events`, `/events/:id/status` | Dates |
| `POST /studio/:artistId/editions`, `/editions/:id/close` | Editions |
| `POST /studio/:artistId/sessions`, `GET …/sessions/:id`, `POST …/:id/close` | Signing tables and their rotating token |
| `POST /sign/:sessionId/join` | A fan joins with the scanned token |
| `GET /editions/remote`, `POST /editions/:id/request` | Remote requests |
| `GET /studio/:artistId/requests`, `POST …/:id/issue`, `…/:id/decline` | Answer requests |
| `GET /studio/:artistId/autographs` | Issued. `format=csv` to export |
| `POST /studio/:artistId/autographs/:id/revoke`, `/correct` | Add to the history |
| `GET|POST /studio/:artistId/team`, `DELETE …/team/:uid` | Team |

## Social

`GET /matches`, `GET /matches/:uid`, `POST /matches/:uid/starters`, `GET /connections`, `POST|DELETE /connections/:uid`, `POST /connections/:uid/accept`, `POST|DELETE /blocks/:uid`, `GET /conversations`, `POST /messages/:uid`, `POST /conversations/:uid/(read|accept|decline)`, `GET /feed`, `POST /posts`, `DELETE /posts/:id`, `POST /posts/:id/react`, `GET|POST /posts/:id/comments`, `GET|POST /communities`, `POST /communities/:id/(join|leave)`, `POST /follow/:artistId`, `GET /following`, `POST /reports`

## Staff

`/staff/r/:resource` works the same for `crm`, `tickets`, `venues`, `events`, `content`, `campaigns`, `calendar` and `automations`:

| Method and path | Does |
|---|---|
| `GET /staff/r/:resource` | List. `q`, one filter field, `dir`, `after`, `archived=1`, `format=csv`, and `format=ics` for the calendar |
| `POST /staff/r/:resource` | Create |
| `GET|PATCH /staff/r/:resource/:id` | Read with history, or change |
| `POST /staff/r/:resource/:id/note` | Log a contact |

Others: `/staff/applications`, `/staff/artists/:id/verification`, `/staff/users`, `/staff/reports`, `/staff/autographs`, `/staff/media`, `/staff/audit`, `/staff/analytics`, `/staff/ai`, `/staff/events/import`, `/staff/automations/(install|runs|tick|test)`, `/staff/calendar/install`, `/staff/r/content/:id/restore/:version`.

Request shapes are the zod schemas in `packages/core/src/schemas.ts` and `resources.ts`.
