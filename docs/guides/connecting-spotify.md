# Connect Spotify

Audience: Fans

See your top artists, songs and recent plays from Spotify in Same Set. Only you can see them.

![Choosing to connect, with what is read and what is not](../../assets/screenshots/test-fixtures/music/choose-to-connect.jpg)
*Test environment. The people, plans and plays shown are synthetic, and the music and payment services are stand-ins.*

## Before you start

- A Spotify account
- Same Set must have Spotify switched on. If not, **Connect** is greyed out and the page says so

## Steps

1. Open **My Music**.
2. Beside Spotify, choose **Connect**. Read what is asked for and what we cannot get.
3. Choose **Continue to Spotify**. Check that the address is `accounts.spotify.com`, then sign in and agree.
4. Spotify sends you back. Each part is ticked off as it really arrives.

## What you should see

A list of what Spotify sent, with a number for each part. The same lists then appear on **My Music**, each with a link back to Spotify.

## What Spotify does not allow

| You might expect | Why it is not here |
|---|---|
| Hours listened, or play counts | Spotify does not supply them |
| Your whole history | Only the last 50 plays are available |
| Spotify in your charts or in Match | Spotify's developer rules forbid both |

For real listening time, [add your history file](listening-analytics.md).

## Stop

Choose **Disconnect and delete**. We delete what we stored and the key that let us in. Spotify has no way for us to cancel its side, so also remove Same Set under **Manage apps** in your Spotify account.

## If something goes wrong

- **Needs connecting again.** Spotify ends access after 180 days. Choose **Connect** again.
- **Did not arrive.** One part failed. The others are kept. Choose **Try again**.
- **You cancelled.** Nothing was stored.
