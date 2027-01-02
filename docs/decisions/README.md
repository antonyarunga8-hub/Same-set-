# Architecture decisions

Each record says what was chosen, why, and what it costs.

## 1. Firebase, with one API in front of it

**Chosen:** Firebase Auth, Firestore, Storage, Cloud Functions, Hosting and Cloud Messaging. Every write goes through an Express API using the Admin SDK.

**Why:** Autographs, edition limits, roles and audit need transactions and trusted code. Writing those as security rules is possible but hard to test and easy to get wrong. With one door, a rule is a single line: clients cannot write.

**Cost:** An extra hop on each write, and offline editing is not supported.

## 2. React with Vite, not Next.js

**Chosen:** A static single-page app.

**Why:** The same build runs on the web, in the desktop window and in the phone shells. Firebase Hosting serves it without a server to run.

**Cost:** Public pages are rendered in the browser. Search engines that run JavaScript can index them. Link previews in chat apps show the general title. If organic search becomes a main channel, add prerendering for `/artists`, `/events` and `/stories`.

## 3. Capacitor for phones and Tauri for desktop, not separate native apps

**Chosen:** Thin shells around the one interface.

**Why:** One interface to build, test and keep accessible. Tauri uses the system webview, so the installer is small, and our shell gives the page no access to the computer.

**Cost:** Fewer native touches. If the signing surface needs pressure or tilt from a stylus, a native module can be added for that screen alone.

## 4. Ed25519 seals, not a blockchain

**Chosen:** Each autograph is a canonical JSON record, hashed with SHA-256 and sealed with Ed25519. Public keys are published.

**Why:** It proves a record came from Same Set and has not changed, costs nothing per signature, and allows revocation with history.

**Cost:** People trust Same Set as the issuer. We say so, and make no blockchain claim.

## 5. Transactional outbox for automation

**Chosen:** Events are written to `outbox`, a trigger processes them, and a five-minute scheduler recovers anything missed.

**Why:** A failed notification must not undo an autograph, and must not be lost either. Each action records its own result, so a retry does not repeat work.

**Cost:** Automations can run a few seconds late.

## 6. Matching is arithmetic, not AI

**Chosen:** A weighted comparison of fields both people filled in and opted in to.

**Why:** Every reason can be traced to an item on both profiles. A model could invent one.

**Cost:** It will not notice that two differently named genres are close.

## 7. One definition for back-office records

**Chosen:** `packages/core/src/resources.ts` defines relationships, tickets, venues, events, content, campaigns, calendar and automations. It produces the validation, tables, forms, exports, approval gates and database indexes.

**Why:** Eight sections that cannot drift apart.

**Cost:** A section that needs a very different screen must be built separately.

## 8. Generated card artwork

**Chosen:** Stage lights drawn from the card's record number.

**Why:** No licensed photography exists, and using artist images without rights is not acceptable.

**Cost:** Cards do not show the actual show unless the fan adds a photo.

## 9. Real listening time comes from files, not connections

**Chosen:** Analytics count plays from files members download from Spotify and Apple. Connected accounts show lists only.

**Why:** Neither service supplies listening time to apps, and Spotify forbids analysing what it does supply. An estimate would look like a fact.

**Cost:** Members must ask for a file and wait for it.

## 10. Ask the provider, every time

**Chosen:** A payment succeeds only when our server asks the provider and the amount matches. Webhooks and browsers only prompt the question.

**Why:** Webhooks can be forged, M-Pesa does not sign its own, and a return address proves nothing.

**Cost:** One more request for each payment, and a few seconds of waiting.

## 11. Hosted payment pages

**Chosen:** Paystack and PayPal collect payment details on their own pages.

**Why:** Card numbers never touch Same Set, which keeps the security burden small.

**Cost:** Members leave the app for a moment, and we do not control the look of that page.

## 12. Practice music made by our own code

**Chosen:** The practice tracks, loops and stems are generated from instructions in `packages/core/src/tracks.ts`.

**Why:** Every sound has a certain owner. Tempo, key and beats are known exactly, so the studio's analysis can be tested against the truth.

**Cost:** They sound like practice material, not records.

## 13. Courses need two people

**Chosen:** Nobody can verify or publish a course they edited, and the starter courses arrive under review.

**Why:** Teaching a mistake to many people is worse than opening a week later.

**Cost:** A team of one cannot open a course.
