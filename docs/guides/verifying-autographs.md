# Check an autograph

Audience: Everyone

Anyone can check a Same Set autograph, with no account.

![A genuine autograph](../../assets/screenshots/test-fixtures/web/autograph-verification.jpg)
*Test environment. The people, artists and events shown are synthetic.*

## Before you start

You need the QR code on the card, the verification link, or the autograph ID.

## Steps

1. Scan the QR code, or open **Verify an autograph** and enter the ID.
2. Read the result.
3. Check the artist, concert, edition and number match what you were told.

## What the result means

| Result | Meaning |
|---|---|
| This autograph is genuine | The record matches its seal and has not been revoked |
| This autograph was revoked | It was issued, then withdrawn. The history says why |
| This record has been altered | The stored record no longer matches its seal. Do not trust it |

## Who signed it

- **Artist-authenticated.** Signed by the verified artist from their own account.
- **Representative-issued.** Issued by a team member the artist authorized.
- **Fan-uploaded image.** A photo of a signature. We have not authenticated it, and it has no verification page.
- **Unverified record.** Written down by a fan from memory.

## How it works

Each autograph is turned into a fixed text record with the signature strokes inside it. We compute its SHA-256 fingerprint and seal it with an Ed25519 key. If anyone changes a single character, the seal no longer matches. The public keys are at `/api/verify-keys`, so a developer can check a record without trusting our page.

This is a digital signature kept by Same Set. It is not a blockchain record and we do not claim it is.

## If something goes wrong

- **Not found.** Check the ID. A card with no autograph has nothing to verify.
- **The address is not ours.** A fake page can show a fake result. Open Same Set yourself and enter the ID.

## Privacy

The page shows the holder's handle only if they made that concert card public.
