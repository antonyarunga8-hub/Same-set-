# See your listening

Audience: Fans

Hours, plays, top artists and how your taste moved, counted from your own files.

![Listening analytics](../../assets/screenshots/test-fixtures/music/listening-analytics.jpg)
*Test environment. The people, plans and plays shown are synthetic, and the music and payment services are stand-ins.*

## Why you need a file

No music service tells another app how long you listened. Your own download does contain it. So that is what we count, and we never estimate.

## Get your file

| Service | Where | What to add |
|---|---|---|
| Spotify | Account, **Privacy**, **Download your data**. Ask for **Extended streaming history** for your whole history | Files named `Streaming_History_Audio_…json` or `StreamingHistory…json` |
| Apple Music | privacy.apple.com, **Request a copy of your data**, media services | `Apple Music Play Activity.csv` |

The service emails you when it is ready. It can take from a few days to a month.

## Steps

1. Unzip the download.
2. Open **My Music** and choose the files. You can add several at once.
3. Open **Listening**. Choose a period, and days, weeks or months.

The file is read in your browser. Only the song, artist, genre, time and length are sent. Your IP address, device and location stay on your computer.

## Where each figure comes from

| Figure | Source |
|---|---|
| Hours heard | Added up from the time in your file |
| Plays | Listens of 30 seconds or more |
| Days in a row, new artists, taste by month | Worked out by us from those plays |
| Genres | Your file, if it has them. Spotify's does not |
| Library genres | Supplied by Apple Music. Songs you keep, not plays |

If something is missing from your files, the page says so.

## Read the charts

Point at a bar, or move to the chart and use the arrow keys. **Show as a table** gives the same numbers as text.

## If something goes wrong

- **Not a history file.** Check the names above. Account and playlist files do not contain plays.
- **Plays were repeated.** The files overlap. Each listen is stored once.
- **An artist should not count.** Add them under **Match and privacy**, **Artists to keep out**.
