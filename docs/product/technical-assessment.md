# Technical assessment

Date: 1 January 2027. Scope: the state of the project before building, and what that meant.

## What existed

The GitHub repository was empty: no branches, no files. There was no earlier Same Set code, data or design to preserve.

## Constraints found

| Constraint | Consequence |
|---|---|
| No Firebase project or credentials supplied | Built and tested on the Firebase emulators. Nothing is deployed |
| No AI, ticketing or push credentials | Those features are implemented and report "not configured" until keys exist. No responses are mocked |
| No licensed concert or artist photography | Card artwork is generated from the record number. No artist likeness is used |
| Build machine is Windows, without the Android SDK or macOS | Android, iOS, macOS and Linux are compiled in GitHub Actions instead |
| No legal text supplied | Privacy and terms guides describe behaviour and are marked as needing a lawyer. No licence file is included |

## Main risks and how the design answers them

| Risk | Answer |
|---|---|
| Someone signs as an artist they are not | Human verification, per-artist permissions checked on the server, and the signer's class sealed into the record |
| A database edit forges an autograph | The sealed payload is checked on every view. The key lives in Secret Manager, not in the database |
| A client writes what it should not | Clients cannot write to the database at all |
| A photo of a table QR code is shared | Codes change every 30 seconds and the signer checks a code on the fan's screen |
| Matching reveals more than people expect | Off by default, each part opted in separately, reasons built only from shared items |
| AI costs or content get out of hand | Monthly budget, daily limits, human approval before anything is published |

## Product description

Same Set has three audiences. Fans keep a concert wallet, collect verifiable autographs and meet people with shared taste. Artists sign, post dates and work with a team. Staff verify artists, moderate, support, publish and plan marketing. It makes money for nobody yet: no payments are implemented, by decision, because none were authorised.
