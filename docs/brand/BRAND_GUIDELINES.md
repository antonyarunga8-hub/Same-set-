# Same Set brand guidelines

![Every version of the logo](../../assets/brand/jpg/logo-variations.jpg)

## The idea

**Your music. Your people. Your history.**

Same Set is about two people who were at the same show. The symbol is a record cut in half, with one half slid along by a single groove. The two halves are identical: the right one is the left one, turned around. Where they meet, they form an S.

![How the symbol is built](../../assets/brand/jpg/logo-construction.jpg)

Blue is one person, violet is the other. It can be a fan and an artist, or two fans.

## Versions

Files are in [`assets/brand`](../../assets/brand). Use SVG wherever you can, and PNG where SVG is not accepted.

| Version | File name | Use it for |
|---|---|---|
| Main logo | `logo-horizontal-on-dark`, `-on-light` | Almost everything |
| Stacked logo | `logo-stacked-on-dark`, `-on-light` | Square and narrow spaces, posters |
| Symbol | `symbol-on-dark`, `-on-light` | Where the name is already nearby |
| Black, white | each of the above with `-black` or `-white` | One-colour print, photos, solid colour |
| App icon | `app-icon`, and `app-icon-1024.png` | App stores and home screens |
| Favicon | `favicon` | Browser tabs |
| Social avatar | `social-avatar` | Profile pictures |

"On dark" means the version made for dark backgrounds.

## Colour

### Logo

| Use | Top | Bottom |
|---|---|---|
| Left half, on dark | `#5B92FF` | `#2F6BFF` |
| Right half, on dark | `#A48DFF` | `#7657F2` |
| Left half, on light | `#2F6BFF` | `#1F57E7` |
| Right half, on light | `#7C5CF0` | `#5A3BD6` |
| Name, on dark | `#EEF2FF` | |
| Name, on light | `#0A1022` | |

The gradient always runs straight down, and each half keeps its own colour. Every logo colour has at least 4 to 1 contrast with its background.

### Interface

| Role | Dark theme | Contrast | Light theme | Contrast |
|---|---|---|---|---|
| Background | `#060914` midnight navy | | `#EEF1F9` | |
| Panel | `#0D1326` | | `#FFFFFF` | |
| Raised | `#161E38` | | `#E3E8F5` | |
| Line | `#253052` | | `#CCD4E8` | |
| Text | `#EEF2FF` | 17.8 | `#0A1022` | 16.7 |
| Quiet text | `#9AA6C8` | 8.2 | `#505B78` | 6.0 |
| Electric blue, main actions | `#3D7BFF` | 5.2 under its label | `#1F57E7` | 5.9 under its label |
| Violet, accent | `#A48DFF` | 7.4 | `#6A4BE0` | 5.0 |
| Amber, favourites and notices | `#FFC069` | 12.3 | `#8A5200` | 5.7 |
| Red, problems | `#FF8296` | 8.4 | `#B3213B` | 5.8 |
| Green, genuine | `#63DCAE` | 11.7 | `#0B6B4B` | 5.8 |

Contrast is against the page background, as WCAG measures it. Body text needs 4.5. Never use colour alone to say something: genuine and revoked autographs also have words and an icon.

The values live in `apps/web/src/styles.css`. Change them there, and here.

## Type

| Typeface | For | Settings |
|---|---|---|
| **Anybody** | The name, headings, artist names on cards | Width 125, weight 780, tracking -2% |
| **Familjen Grotesk** | Everything else | Weights 400 to 700 |

Both are free under the SIL Open Font License 1.1. In the logo files the name is already drawn as shapes, so no font is needed to open them.

Write **Same Set**, two words, each with a capital. Headings use sentence case.

## Space and size

- **Clear space:** keep a gap around the logo at least as wide as the line in the symbol, which is 13.5% of its height. The files include it.
- **Smallest main logo:** 24 pixels or 8 mm high.
- **Smallest symbol:** 16 pixels or 5 mm high. Below 24 pixels use the favicon file, where the symbol fills more of its tile.

## Please do

- Pick the version made for your background
- Use white on photos, concert art and solid colour
- Keep the symbol to the left of the name, or above it

## Please do not

- Change the colours, swap the halves, or make both halves one colour outside the black and white versions
- Stretch, tilt, outline, or add a shadow. The cards in the app tilt, and the symbol printed on them tilts too
- Set the name in another typeface, or write it in capitals
- Put the coloured logo on a photo, or on blue or violet
- Place an artist's name or picture beside the logo in a way that suggests they endorse Same Set, unless they have agreed in writing

## Look and feel

Dark first, like a room before the lights come up. Blue and violet beams, a crowd at the bottom edge, and one clear action on each screen. Panels catch a little light along the top. Glass blur is for bars that sit over moving content, and nothing else.

The stage art is drawn from each card's own number, so every card is different and no picture is borrowed. Do not use stock photographs or artist photographs without permission.

Movement is slow, small, and off for anyone who asks their device to reduce motion.

## Making the files again

`pnpm brand` draws every file from one set of measurements in `scripts/brand/build.mjs`. Do not edit the exported files by hand. `node scripts/mobile-branding.mjs` puts the icon and launch screen into the phone projects.

## Before you register it

The symbol and logo were drawn for this project. Nobody has searched trademark registers for the name or the symbol. Do that before launch.
