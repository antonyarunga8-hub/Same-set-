# Same Set Match

Audience: Fans

Match finds people who share your music, and tells you why. It compares only what both of you chose to share.

![Matches with their reasons](../../assets/screenshots/test-fixtures/ai-matching/music-and-humour-matching.jpg)
*Test environment. The people, artists and events shown are synthetic.*

## Before you start

1. Open **Settings** and turn on **Show me to people who share my music**.
2. Add favourite artists, songs and genres to your profile.
3. To use real listening too, open **My Music**, **Match and privacy**, and choose what it may compare.

## Steps

1. Open **People**. The page says how many people it compared you with.
2. Read the reasons on each match. Every reason names something you both have.
3. Look at the artists they play that you might like, and concerts that suit you both.
4. Open their profile, or choose **Connect**.

![A match from listening files](../../assets/screenshots/test-fixtures/music/match-results.jpg)
*Test environment. The people and plays shown are synthetic.*

## How the score is worked out

| Part | Weight | Compares | Needs |
|---|---|---|---|
| Music | 5 | Favourite artists (3), genres (2), songs (1) | Matching on |
| Listening | 4 | Artists, songs, albums and genres from Apple Music or your files | Both turned it on |
| Concerts | 3 | The same concerts, and artists you have both seen | Both turned on concerts |
| Communities | 2 | Communities you both joined | Both turned it on |
| Humour | 2 | What makes you laugh | Both turned on humour |
| Concert style | 1 | How you like to go to shows | Both turned on concert style |

The score is an estimate of shared taste. It is not a judgement of anyone.

A part with nothing to compare is left out, not counted against you. One shared artist out of one does not count as a perfect match: short lists are scored against at least three items.

## What you should see

Up to a percentage, the reasons, and a bar for each part that counted. If two people share nothing, they are not shown to each other at all.

## Conversation ideas

An empty conversation offers openers built from what you share. If AI is connected and you allowed it in Settings, **Suggest others with AI** writes more. Only the shared interests are sent.

## If something goes wrong

- **No matches yet.** Add more artists. Spelling matters, though capitals and accents do not.
- **Concerts are not counted.** Both people must turn that on.
- **Spotify is not counted.** Spotify's rules forbid using its data for matching. Your own Spotify history file can be used.
- **"Nobody to compare with yet."** Few people have turned matching on. We never show invented people.

## Privacy

Turn matching off at any time and you disappear from matches immediately. Block or report anyone from their profile. More in [Music privacy and consent](music-privacy.md).
