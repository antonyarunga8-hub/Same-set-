![Same Set. Your music. Your people. Your history.](assets/brand/jpg/readme-banner.jpg)

# Same Set

**A music-powered social platform connecting artists and fans through verified digital autographs, concert wallets, shared listening, and an academy for DJs and artists.**

Keep a card for every concert you have been to. Collect autographs that anyone can check. Meet the people who were singing along. Learn to DJ on real decks in your browser.

> [!NOTE]
> **Version 0.3. Not deployed.** Same Set works on a developer's computer and passes its automated tests. There is no public site, and there are no members or artists yet. Spotify, Apple Music, M-Pesa, Paystack, PayPal and AI are built and tested against stand-ins, and **wait for real accounts and keys**. The [completion ledger](docs/product/completion-ledger.md) shows what is finished and how we know.

[Features](docs/FEATURES.md) · [Quick start](#quick-start) · [Documentation](docs/README.md) · [Brand](docs/brand/BRAND_GUIDELINES.md) · [Screenshots](assets/screenshots/SCREENSHOT_INDEX.md) · [Known limitations](docs/KNOWN_LIMITATIONS.md)

![The homepage](assets/screenshots/featured/01-homepage.jpg)

## A look inside

These pictures come from the running app, in an empty test copy. Nothing was made up to fill them.

| Fan dashboard | Concert wallet |
|---|---|
| ![Fan dashboard](assets/screenshots/featured/02-fan-dashboard.jpg) | ![Concert wallet](assets/screenshots/featured/03-concert-wallet.jpg) |
| **Collectible concert card, previewed as you fill it in** | **Autograph studio** |
| ![Concert card](assets/screenshots/featured/04-concert-card.jpg) | ![Autograph studio](assets/screenshots/featured/05-autograph-studio.jpg) |
| **Artist dashboard** | **Music matching, off until you choose it** |
| ![Artist dashboard](assets/screenshots/featured/06-artist-dashboard.jpg) | ![Music matching](assets/screenshots/featured/07-ai-matching.jpg) |
| **Connections** | **Concert listings** |
| ![Connections](assets/screenshots/featured/08-connections.jpg) | ![Concert listings](assets/screenshots/featured/09-event-discovery.jpg) |
| **DJ Studio, playing two built-in tracks** | **Sound library** |
| ![DJ Studio](assets/screenshots/featured/11-decks-and-mixer.jpg) | ![Sound library](assets/screenshots/featured/12-sound-library.jpg) |
| **Connected music, before any keys are added** | **Same Set Wallet, with nothing for sale** |
| ![Connected music](assets/screenshots/featured/13-connected-music.jpg) | ![Same Set Wallet](assets/screenshots/featured/14-same-set-wallet.jpg) |
| **Administration** | |
| ![Administration](assets/screenshots/featured/10-admin-overview.jpg) | [See every screen](assets/screenshots/SCREENSHOT_INDEX.md), on a computer and a phone |

## The idea

Concerts are some of the best nights people have, and little is left of them: a blurry video, a faded ticket, a signature nobody can prove. Same Set gives each night a place, gives each signature proof, and gives people a reason to talk to each other.

## For fans

**Concert wallet.** A card for each show, with the artist, venue, date, photos, and the part only you remember. Sort it into collections or see your whole history as a timeline. Share a card, or download it.

**Connections.** Messages, posts, comments and communities. New accounts are private, and you decide who can reach you.

**Concert listings.** Each one says where it came from: the artist, a ticketing partner, or a fan.

## Your music

**Real listening time.** Music services do not tell apps how long you listened. Your own history file does, so Same Set counts from that: hours, top artists, patterns, new finds. Nothing is estimated.

**Connected accounts.** See your Spotify and Apple Music lists. Spotify's rules keep its data out of charts and matching, and we follow them.

**Same Set Match.** Choose what it may compare. It tells you exactly what you share, and suggests artists and concerts.

## The Academy

**DJ Studio.** Two to four decks with real waveforms, sync, loops, EQ, effects and recording. It measures your timing while you mix. Automated tests listen to the sound itself: synced kicks land within 6 milliseconds.

**Courses that ask you to do something.** Seven starter courses in DJing, production, songwriting, voice and the music business. Opening a lesson does not count. Passing a quiz does, and so does an instructor passing your work. A retake asks new questions.

**Sounds you may use.** Loops, stems, MIDI and practice tracks made for Same Set, under CC BY 4.0.

Starter courses stay closed until a person checks them. Certificates can be checked by anyone and are not accredited.

## Paying

Cards and Airtel Money go through Paystack, and there is M-Pesa and PayPal. Same Set never sees a card number. A payment counts only when our server has asked the provider and the amount matches. There are no built-in prices.

## For artists

**Signing tables.** One QR code for everyone who waited. It changes every 30 seconds, and each fan shows a code so you sign for the right person.

**Limited editions.** Set the size once. The server will not go over it.

**A studio of your own.** Events, news, remote requests, a list of everything you have signed, and a team that can help without your password.

Every artist is checked by a person before they can sign.

## Autographs you can check

Each autograph is a fixed record, hashed with SHA-256 and sealed with an Ed25519 key that is kept outside the database. Anyone can scan it and see whether it is genuine. If it is corrected or revoked, the history stays visible.

The app always says which kind of signature it is: *artist-authenticated*, *representative-issued*, *fan-uploaded* or *unverified*. This is not a blockchain, and we do not claim it is.

## Matching, and where AI fits

Matching compares favourite artists, listening, genres, songs, concerts, communities, humour and concert style, and only what both people chose to share. It is plain arithmetic, so every reason it shows is true.

AI is optional. It can suggest ways to start a conversation, answer questions about a course with links to the lessons, and draft marketing for a person to review. It works within a monthly budget and never publishes anything. Without a key, the app says it is not connected. Live AI output has not been tested yet.

## For the Same Set team

| Area | What it does |
|---|---|
| Verification and moderation | Artist applications, autograph oversight, reports, support tickets |
| CRM | Artists, venues, promoters, partners and leads |
| CMS | Drafts, approval, versions, scheduling and a media library |
| Marketing | Campaigns, a 26-week calendar with CSV and calendar export, and AI drafts |
| Automation | Triggers, conditions and actions, with retries and a run history |
| Finance | Prices, refunds, artist payouts, alerts and a weekly comparison with each provider |
| Academy | Courses with sources and a second person's check, reviews, classes, certificates |
| Access | Sixteen roles, a second factor, and an audit log |

## Quick start

You need Node.js 22 or newer, pnpm 10, Java 17 or newer, and about 4 GB of free memory. You do not need a cloud account.

```
git clone https://github.com/antonyarunga8-hub/Same-set-.git
cd Same-set-
pnpm install
pnpm build:functions
pnpm emulators
```

In a second terminal:

```
pnpm dev:web
```

Open `http://localhost:5273` and register. The app starts empty. To try it with synthetic people and concerts, run `pnpm fixtures`. [More about setup](docs/DEVELOPMENT_SETUP.md)

## Settings, database and sign-in

Development needs no settings: the Firebase emulators provide the database, files and sign-in on your own computer. For a real project, take the names from [.env.example](.env.example). Secrets go in Google Secret Manager, never in a file here.

[Every setting](docs/developer/environment.md) · [Data model](docs/developer/data-model.md) · [Security rules](docs/developer/security-rules.md)

## How it is built

| Layer | Used |
|---|---|
| App | TypeScript, React 19, Vite 8, Tailwind CSS 4, TanStack Query |
| API | Express 5 on Cloud Functions, Node 22, zod |
| Data and sign-in | Firestore, Cloud Storage, Firebase Auth, App Check, Cloud Messaging |
| AI | Claude, optional |
| Sound | Web Audio with AudioWorklet |
| Music and payments | Spotify, MusicKit, Paystack, M-Pesa Daraja, PayPal. All optional |
| Desktop and phone | Tauri 2, Capacitor 9 |
| Tests | Vitest, Firebase emulators, Playwright |

The app can read a little and write nothing. Every change goes through one API, which checks identity, permissions and input, and records privileged actions. [Architecture](docs/ARCHITECTURE.md) · [Decisions and their costs](docs/decisions/README.md)

| Folder | Contents |
|---|---|
| `apps/web` | The app |
| `apps/functions` | API, automations, scheduler |
| `apps/desktop`, `apps/mobile` | Desktop and phone shells |
| `packages/core` | Shared rules: roles, input, matching, sealing, analytics, courses, audio analysis |
| `tests` | Security rules, API and browser tests, screenshots |
| `docs` | Documentation. The guides also appear inside the app |
| `assets` | Logo, screenshots and the marketing calendar |
| `scripts` | Logo generator, emulator launcher and other tools |

## Tests

| Command | Runs |
|---|---|
| `pnpm check` | Lint, types, unit tests, production build |
| `pnpm test:emulated` | Security rules and the API |
| `pnpm test:e2e` | Whole journeys in Chromium |

[Results, and what is not covered](docs/TESTING.md)

## Platforms

| Platform | Status |
|---|---|
| Web, and installed from the browser | Works, tested in Chromium |
| Linux | Compiles and [opens](assets/screenshots/desktop/linux-desktop-app.jpg) in GitHub Actions. Unsigned |
| Windows, macOS | Compile in GitHub Actions. Unsigned |
| Android, iOS | Compile in GitHub Actions. Not run on a device yet |

[Details and remaining steps](docs/CROSS_PLATFORM_SUPPORT.md)

## Deployment

Not done yet. It needs a Firebase project on a paid plan, which is the owner's decision. [What it takes](docs/DEPLOYMENT.md)

## Security and privacy

Accounts start private. Matching, marketing, measurement and AI are off until someone turns them on. Anyone can download or delete their data. Nobody's live location is stored. No outside security review has been done yet.

[Security and privacy](docs/SECURITY_AND_PRIVACY.md) · [Report a vulnerability](SECURITY.md)

## Known limitations

No live deployment. Spotify, Apple Music, payments, AI, ticket import, push notifications and the staff second factor have never run against a real service. Safari, Firefox, real phones and assistive technology are untested. [Full list](docs/KNOWN_LIMITATIONS.md)

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) and the [code of conduct](CODE_OF_CONDUCT.md).

## Licence

No licence has been chosen, so the owner reserves all rights. The practice sounds are offered under CC BY 4.0 to people who use them in the app. Third-party packages keep their own licences. The typefaces are Anybody and Familjen Grotesk, under the SIL Open Font License.
