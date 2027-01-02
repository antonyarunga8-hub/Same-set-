# Features

**Working** means built and covered by tests that passed. **Partly working** means some of it has never run against a live service.

## Fans

| Feature | State | Guide |
|---|---|---|
| Account, profile, privacy settings, download and deletion of data | Working | [Create your account](guides/fan-registration.md) |
| Concert wallet: cards, collections, favourites, search, timeline | Working | [Concert wallet](guides/concert-wallet.md) |
| Memories and photos, with a live preview of the card | Working | [Save a memory](guides/concert-memories.md) |
| Sharing and downloading a card | Working | [Concert wallet](guides/concert-wallet.md) |
| Collecting autographs at a table or by request | Working | [Collect an autograph](guides/collecting-autographs.md) |
| Concert listings, each with its source | Working | [Find a concert](guides/finding-concerts.md) |

## Your music

| Feature | State | Guide |
|---|---|---|
| Connect Spotify: top artists and tracks, recent plays, saved songs, playlists | Partly working. Tested against a stand-in. Needs Spotify keys | [Spotify](guides/connecting-spotify.md) |
| Connect Apple Music: library, heavy rotation, recent plays | Partly working. Tested against a stand-in. Needs an Apple Developer account | [Apple Music](guides/connecting-apple-music.md) |
| A sync screen that moves only when something really arrives | Working | [Syncing](guides/music-synchronization.md) |
| Listening time, top artists, patterns, discoveries, taste by month, from your own history files | Working | [Your listening](guides/listening-analytics.md) |
| Shazam library file | Working | [Shazam](guides/shazam.md) |
| Recognising a song with the microphone | Not built. Apple offers it only to native apps | |
| Same Set Match: listening, communities, suggested artists and concerts | Working | [Same Set Match](guides/music-matching.md) |

## Paying

| Feature | State | Guide |
|---|---|---|
| Same Set Wallet: plans, receipts, history, refunds | Working, with nothing for sale until staff set a price | [Plans](guides/subscriptions.md) |
| Visa, Mastercard and Airtel Money through Paystack | Partly working. Tested against a stand-in | [Cards](guides/paying-by-card.md) · [Airtel Money](guides/airtel-money.md) |
| M-Pesa prompt | Partly working. Tested against a stand-in | [M-Pesa](guides/mpesa.md) |
| PayPal, in US dollars | Partly working. Tested against a stand-in | [PayPal](guides/paypal.md) |
| Apple Pay | Depends on Paystack. Kenya is not on Apple's list | [Apple Pay](guides/apple-pay.md) |
| Card renewals, retries after a failed renewal, reminders | Partly working. Tested against a stand-in | [Plans](guides/subscriptions.md) |
| Entry passes that work once | Working | [Ways to pay](guides/payment-methods.md) |
| Artist earnings and payouts to M-Pesa, PayPal or Payoneer | Working. Staff send the money and record it | [Earnings](guides/artist-payouts.md) |

## Academy

| Feature | State | Guide |
|---|---|---|
| Seven starter courses: three DJ levels, production, songwriting, voice, music business | Working. They wait for a person to check them | [Learn](guides/academy-students.md) |
| Progress, practice log, portfolio, mentoring, classes | Working | [Learn](guides/academy-students.md) |
| Quizzes marked by the server, with new questions on a retake | Working | [Checkpoints](guides/academy-assessment.md) |
| Practical work reviewed by an instructor | Working | [Checkpoints](guides/academy-assessment.md) |
| Sealed certificates that anyone can check. Not accredited | Working | [Learn](guides/academy-students.md) |
| AI tutor that cites lessons | Partly working. Needs a key, answers never reviewed | [AI tutor](guides/ai-tutor.md) |
| DJ Studio: two to four decks, waveforms, sync, loops, EQ, effects, recording, review | Working in Chromium | [DJ Studio](guides/dj-studio.md) |
| DJ controllers, key lock, a second sound output | Not built | [Audio and devices](platforms/audio.md) |
| Sound library: loops, stems, MIDI and practice tracks made for Same Set | Working | [Sound library](guides/sound-library.md) |
| Curriculum editor with sources, versions and a second person's check | Working | [Teach](guides/academy-instructors.md) |

## Artists

| Feature | State | Guide |
|---|---|---|
| Application, reviewed by a person | Working | [Apply](guides/artist-onboarding.md) |
| Editions with a fixed size, signing tables with a changing QR code, remote requests | Working | [Issue autographs](guides/issuing-autographs.md) |
| Profile, events, news, and a list of everything issued, with CSV export | Working | [Artist studio](guides/autograph-studio.md) |
| Team members with separate permissions | Working | [Manage your team](guides/artist-team.md) |

## Autographs and checking them

| Feature | State | Guide |
|---|---|---|
| Sealed records (SHA-256 and Ed25519) and a public page to check them | Working | [Check an autograph](guides/verifying-autographs.md) |
| Corrections and revocations that stay in the history | Working | [Autograph disputes](guides/autograph-disputes.md) |
| Blockchain | Not used, and not claimed | |

## People

| Feature | State | Guide |
|---|---|---|
| Matching on music, listening, concerts, communities, humour and concert style, with reasons | Working. Plain arithmetic, no AI | [Music matching](guides/music-matching.md) |
| Connections, messages, posts, comments, communities | Working | [Messages and communities](guides/messages-and-communities.md) |
| Blocking and reporting | Working | [Connect with people](guides/connecting-with-people.md) |
| Conversation ideas written by AI | Partly working. Needs a key, output never reviewed | [AI](developer/ai.md) |

## Same Set team

| Feature | State | Guide |
|---|---|---|
| Sixteen roles, permissions, audit log | Working | [Administration handbook](guides/admin-handbook.md) |
| Payments, refunds, payouts, weekly comparison with providers, alerts | Partly working. Tested against stand-ins | [Finance handbook](guides/finance-handbook.md) |
| Artist verification, autograph oversight, moderation, support desk | Working | [Moderation and support](guides/moderation-and-support.md) |
| CRM: artists, venues, promoters, partners, leads | Working | [Relationships](guides/crm.md) |
| CMS: drafts, approval, versions, scheduling, media library | Working | [Content](guides/cms.md) |
| Campaigns and a 26-week marketing calendar, with CSV and calendar export | Working | [Campaigns](guides/campaigns.md) |
| Automations with retries and a run history | Working | [Automations](guides/automations.md) |
| AI marketing drafts, always reviewed by a person | Partly working. Needs a key | [AI marketing team](guides/ai-marketing.md) |
| Ticketmaster import | Partly working. Never called with a real key | [Integrations](developer/integrations.md) |
| Staff second factor, App Check, push notifications | Partly working. They need a live project | [Deployment](DEPLOYMENT.md) |

See them in the [screenshot index](../assets/screenshots/SCREENSHOT_INDEX.md).
