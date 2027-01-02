# Security rules

`firestore.rules` and `storage.rules` allow very little on purpose.

| Path | Client may |
|---|---|
| `notifications/{id}` | Read, if it is theirs |
| `conversations/{id}` and its messages | Read, if they are a member |
| `events/{id}` | Read, if published |
| `artists/{id}` | Read, if verified |
| Everything else in Firestore | Nothing |
| Storage | Nothing. Images are served by `/api/media/:id` after a permission check |

No client can write anywhere. The API uses the Admin SDK, which bypasses rules, so each route performs its own check.

## Changing a rule

1. Ask whether an API route would do. It usually would.
2. Write the failing test in `tests/rules/rules.test.ts`, for the person who must be refused as well as the one allowed.
3. Run `pnpm test:emulated`.

## Audio and video

`POST /files` takes up to 25 MB, and 500 MB for each learner. The type is read from the file's first bytes, not its name. Files are private, have no public address, and are sent only after a permission check, with a fixed audio or video type so a browser cannot run them as a page.

They are **not scanned for malware**. Cloud Storage has no built-in scanner. Add one, for example ClamAV on Cloud Run, before opening uploads to the public.

## Images

Uploads are decoded and re-encoded with sharp. That proves the file is an image, removes location and camera data, and drops anything hidden after the picture. Files are at most 8 MB in, and 2,000 pixels on the long side when stored.
