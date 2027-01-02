/** Writes assets/ASSET_INDEX.md and assets/screenshots/SCREENSHOT_INDEX.md from the files that exist. Run: pnpm assets */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

const root = resolve(import.meta.dirname, '..'),
  assets = join(root, 'assets'),
  shots = join(assets, 'screenshots');
const walk = (d: string): string[] =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
const rel = (f: string, from: string) => f.slice(from.length + 1).replaceAll('\\', '/');
const images = walk(assets)
  .filter((f) => /\.(jpe?g|png|svg)$/.test(f))
  .sort();

// ---- screenshots ----
const lib = JSON.parse(readFileSync(join(shots, 'library.json'), 'utf8')) as { date: string; rows: string[] };
const native = images.filter((f) => rel(f, shots).startsWith('desktop/'));
for (const f of images.filter((x) => x.startsWith(shots)))
  if ((await sharp(f).metadata()).format !== 'jpeg') throw new Error(`${f} is not a JPEG`);
const nativeRows = await Promise.all(
  native.map(async (f) => {
    const m = await sharp(f).metadata();
    return `| [${rel(f, shots)}](${rel(f, shots)}) | Linux desktop app | ${m.width} x ${m.height} | ${m.width} x ${m.height} | ${lib.date} | Partly working | The installed program's own window. No server connected |`;
  }),
);
const guide = images.filter((f) => rel(f, shots).startsWith('test-fixtures/'));
writeFileSync(
  join(shots, 'SCREENSHOT_INDEX.md'),
  `# Screenshot index

Every picture is a JPEG taken from the running app by a script (\`pnpm screenshots\`). None is a mock-up.

**What they show.** A new, empty copy of Same Set in an isolated test environment. Nothing was made up to fill the screens, so most of them are real empty states. The only records are test accounts named Test Fan, Test Admin and Test Artist. The artist studio opens only for a verified artist, so Test Artist went through the real application and approval inside that environment. It is not a real artist. The yellow strip at the top is the app's own notice that it is a test environment.

**Status.** *Working* means the feature is built and tested. *Partly working* means some of it has never run against a live service. The [completion ledger](../../docs/product/completion-ledger.md) has the details.

| File | Area | Window | Image in pixels | Captured | Status | Note |
|---|---|---|---|---|---|---|
${[...lib.rows, ...nativeRows].join('\n')}

## Screens we could not capture

| Screen | Why |
|---|---|
| A real member's wallet, matches, messages or community | The app has not been deployed, so there are no members |
| A real artist's profile, signing or verified autograph | No real artist has an account. We do not stage one |
| Live AI output | No AI key is connected |
| Push notifications and the staff second factor | They need a live Firebase project |
| Imported ticket listings | No Ticketmaster key is connected |
| A real Spotify or Apple Music account | No keys. The guide pictures use local stand-ins and say so |
| A real payment, card page, M-Pesa prompt, PayPal or Airtel Money page | No provider account. Those pages belong to the providers |
| Apple Pay | Nobody has confirmed that it is offered for a Kenyan business |
| An AI tutor answer | No AI key. The tutor says so |
| Windows and macOS apps | They compile on GitHub, but nobody has opened them yet |
| Android and iPhone apps | They compile on GitHub, but have not run on a device. Pictures in \`mobile/\` are the web app at phone size |

## Guide pictures with test data

Some guides need to show a feature in use. Those ${guide.length} pictures are kept apart in [test-fixtures](test-fixtures) and use synthetic people, artists and events. Spotify, Apple Music and the payment companies in them are stand-ins on the same computer, so those pictures are not proof of a live connection. They are never used on the front page, and each guide says so beside the picture.

${guide.map((f) => `- [${rel(f, shots)}](${rel(f, shots)})`).join('\n')}
`,
);

// ---- everything else ----
const PURPOSE: [RegExp, string][] = [
  [/logo-horizontal-on-dark/, 'Main logo, for dark backgrounds'],
  [/logo-horizontal-on-light/, 'Main logo, for light backgrounds'],
  [/logo-horizontal-black/, 'Main logo in black, for one-colour printing'],
  [/logo-horizontal-white/, 'Main logo in white, for photos and solid colour'],
  [/logo-stacked-on-dark/, 'Stacked logo, for dark backgrounds'],
  [/logo-stacked-on-light/, 'Stacked logo, for light backgrounds'],
  [/logo-stacked-black/, 'Stacked logo in black'],
  [/logo-stacked-white/, 'Stacked logo in white'],
  [/symbol-on-dark/, 'Symbol, for dark backgrounds'],
  [/symbol-on-light/, 'Symbol, for light backgrounds'],
  [/symbol-black/, 'Symbol in black'],
  [/symbol-white/, 'Symbol in white'],
  [/app-icon-1024/, 'Square source for desktop and iPhone icons'],
  [/icon-maskable/, 'Installed web app icon, for phones that crop it'],
  [/icon-192|icon-512|public\/icon\.svg/, 'Installed web app icon'],
  [/apple-touch-icon/, 'iPhone home screen icon for the web app'],
  [/app-icon/, 'App icon'],
  [/favicon/, 'Browser tab icon'],
  [/og-image|social-share/, 'Preview picture when a link is shared'],
  [/social-header/, 'Profile banner for social accounts'],
  [/social-avatar/, 'Profile picture for social accounts'],
  [/readme-banner/, 'Banner on the GitHub page'],
  [/logo-variations/, 'Presentation sheet with every version'],
  [/logo-construction/, 'How the symbol is built'],
];
const row = async (f: string) => {
  const ico = f.endsWith('.ico'),
    m = ico ? null : await sharp(f).metadata();
  const r = rel(f, root);
  const why = PURPOSE.find(([x]) => x.test(r))?.[1];
  if (!why) throw new Error(`Say what ${r} is for in tests/asset-index.ts`);
  return `| [${r}](../${r}) | ${ico ? 'ICO' : m!.format!.toUpperCase()} | ${ico ? '16, 32 and 48' : `${m!.width} x ${m!.height}`} | ${Math.max(1, Math.round(statSync(f).size / 1024))} KB | ${why} |`;
};
const brand = images.filter((f) => !f.startsWith(shots));
const web = walk(join(root, 'apps/web/public'))
  .filter((f) => /\.(jpg|png|svg|ico)$/.test(f))
  .sort();
writeFileSync(
  join(assets, 'ASSET_INDEX.md'),
  `# Asset index

Every image here was made for Same Set. There are no stock pictures, artist photographs or generated images. Written by \`pnpm assets\`.

**Rights.** The logo, brand images and screenshots belong to the repository owner. No licence has been chosen, so all rights are reserved.

## Logos and brand images

Source for all of them: \`scripts/brand/build.mjs\`. See the [brand guidelines](../docs/brand/BRAND_GUIDELINES.md).

| File | Format | Size in pixels | File size | Use |
|---|---|---|---|---|
${(await Promise.all(brand.map(row))).join('\n')}

## Copies the app serves

| File | Format | Size in pixels | File size | Use |
|---|---|---|---|---|
${(await Promise.all(web.map(row))).join('\n')}

## Screenshots

${images.length - brand.length} JPEG files, listed one by one in the [screenshot index](screenshots/SCREENSHOT_INDEX.md).

## Illustrations

None are stored as files. The stage lights and crowd on cards and banners are drawn by the app from each card's number (\`apps/web/src/card.tsx\`).

## Other files

| File | What it is |
|---|---|
| [marketing/same-set-calendar-2027-h1.csv](marketing/same-set-calendar-2027-h1.csv) | The 26-week marketing plan, as a spreadsheet |
| [marketing/same-set-calendar-2027-h1.ics](marketing/same-set-calendar-2027-h1.ics) | The same plan, for calendar apps |

## From other people

| What | Licence | Where |
|---|---|---|
| Anybody, the headline typeface. Also outlined in the logo | SIL Open Font License 1.1 | npm, \`@fontsource-variable/anybody\` |
| Familjen Grotesk, the text typeface | SIL Open Font License 1.1 | npm, \`@fontsource-variable/familjen-grotesk\` |
| Lucide interface icons | ISC | npm, \`lucide-react\` |
`,
);
console.log(`${images.length} assets indexed.`, existsSync(join(assets, 'INDEX.md')) ? 'INDEX.md is out of date' : '');
