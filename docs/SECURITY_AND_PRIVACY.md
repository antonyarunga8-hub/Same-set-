# Security and privacy

To report a vulnerability, follow [SECURITY.md](../SECURITY.md). Please do not open a public issue.

## Security

| Protection | How |
|---|---|
| Database | Clients cannot write. They can read only their own notifications and conversations, and a few records that are theirs |
| Staff access | Nine roles with separate permissions, a second factor, and a log of privileged actions |
| Artist accounts | A person checks every application. Only verified artists, and people they allow, can issue autographs |
| Autographs | Sealed with a key kept outside the database, and checked on every view |
| Uploads | Images are rebuilt, which removes location data and hidden content |
| Payments | Card numbers never reach us. A payment counts only after our server has asked the provider. Finance has its own roles, and nobody can refund or pay themselves |
| Connected accounts | Tokens, saved card codes and payout details are encrypted with a key kept outside the database |
| Audio and video | Checked by content, private, size limits. Not scanned for malware yet |
| Abuse | Limits on sign-up, messages, requests, uploads and AI. Blocking and reporting everywhere people meet |
| Secrets | Kept in Google Secret Manager. Every push is scanned for committed secrets |

## Privacy

- New accounts are private. Matching, marketing, measurement and AI start off
- We do not store live location
- Matching compares only what both people chose to share, and shows its reasons. It does not guess at health, beliefs or personality
- Connected music is visible only to its owner until they choose otherwise. Staff see sync failures, never listening
- Learning is private, and is never used to train AI
- Anyone can download their data or delete their account from Settings
- AI receives the interests two people share, and never names, messages or notes

## Not done yet

- No outside security review, and no payment security (PCI) assessment
- No malware scanning of uploaded audio and video
- The staff second factor and App Check have not been tested on a live project
- Messages are not end-to-end encrypted
- Somebody with direct database access could change the audit log
- The privacy and terms pages are drafts that need a lawyer

More: [Privacy guide for members](guides/privacy-and-your-data.md) · [Security rules](developer/security-rules.md) · [Data retention](operations/data-retention.md) · [Incident procedure](operations/security-incident.md)
