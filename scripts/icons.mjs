// Builds the PNG icons from the one SVG source.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const sharp = createRequire(new URL('../tests/package.json', import.meta.url))('sharp');
const svg = readFileSync('apps/web/public/icon.svg', 'utf8'),
  full = svg.replace('rx="15" ', '');
const out = (src, size, file) =>
  sharp(Buffer.from(src), { density: 72 * (size / 64) })
    .resize(size, size)
    .png()
    .toFile(file);
await out(svg, 192, 'apps/web/public/icon-192.png');
await out(svg, 512, 'apps/web/public/icon-512.png');
// Maskable icons are cropped to a circle on some phones, so the mark sits inside the safe zone.
await out(
  full.replace(/(<rect[^>]*\/>)(.*)<\/svg>/s, '$1<g transform="translate(9.6 9.6) scale(.7)">$2</g></svg>'),
  512,
  'apps/web/public/icon-maskable.png',
);
await out(full, 1024, 'assets/brand/app-icon-1024.png');
