// Draws every Same Set logo file from one geometry. Run: pnpm brand
// The mark is a record cut in half and slid by one groove: two identical halves, one turned 180 degrees, joined in an S.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const sharp = createRequire(new URL('../../tests/package.json', import.meta.url))('sharp');
// "Same Set" in Anybody (weight 780, width 125) and the brand statement in Familjen Grotesk, as outlines. 1000 units per em.
const text = JSON.parse(readFileSync(new URL('./outlines.json', import.meta.url), 'utf8'));
const OUT = 'assets/brand',
  WEB = 'apps/web/public';
for (const d of ['svg', 'png', 'jpg']) mkdirSync(`${OUT}/${d}`, { recursive: true });

// ---- geometry ----
const R = 8, // one groove
  T = 10, // line thickness
  W = 6 * R + T,
  H = 8 * R + T; // 58 x 74
const n = (v) => +v.toFixed(3);
/** Half a ring, as a filled outline. */
const half = (cy, r, left) => {
  const x = W / 2,
    o = r + T / 2,
    i = r - T / 2,
    a = left ? 0 : 1;
  return `M${x} ${n(cy - o)}A${o} ${o} 0 0 ${a} ${x} ${n(cy + o)}V${n(cy + i)}A${i} ${i} 0 0 ${1 - a} ${x} ${n(cy - i)}Z`;
};
const up = H / 2 - R,
  down = H / 2 + R;
const LEFT = half(up, R, true) + half(up, 3 * R, true),
  RIGHT = half(down, R, false) + half(down, 3 * R, false);
// In two colours, the left half runs a hair under the right one so no background shows along the join.
const JOIN = [up - R, up + R, up + 3 * R].map((y) => `M${W / 2 - 0.1} ${n(y - T / 2)}v${T}h.5v${-T}Z`).join('');

// ---- colour ----
const NAVY = '#060914',
  LIGHT = '#EEF1F9';
const TONES = {
  dark: { a: ['#5B92FF', '#2F6BFF'], b: ['#A48DFF', '#7657F2'], ink: '#EEF2FF' },
  light: { a: ['#2F6BFF', '#1F57E7'], b: ['#7C5CF0', '#5A3BD6'], ink: '#0A1022' },
  white: { ink: '#FFFFFF' },
  black: { ink: '#000000' },
};
let uid = 0;
/** The symbol at a position and height. */
function mark(tone, x, y, h) {
  const c = TONES[tone],
    s = n(h / H),
    at = `transform="translate(${n(x)} ${n(y)}) scale(${s})"`;
  if (!c.a) return `<path ${at} fill="${c.ink}" d="${LEFT}${RIGHT}"/>`;
  const id = `m${++uid}`,
    g = (k, [p, q]) =>
      `<linearGradient id="${id}${k}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${H}"><stop stop-color="${p}"/><stop offset="1" stop-color="${q}"/></linearGradient>`;
  return `<defs>${g('a', c.a)}${g('b', c.b)}</defs><g ${at}><path fill="url(#${id}a)" d="${LEFT}${JOIN}"/><path fill="url(#${id}b)" d="${RIGHT}"/></g>`;
}
/** Outlined text with its capital height set, standing on a baseline. */
const words = (k, fill, x, base, cap) =>
  `<path transform="translate(${n(x)} ${n(base)}) scale(${n(cap / text[k].cap)})" fill="${fill}" d="${text[k].d}"/>`;
const width = (k, cap) => (text[k].width * cap) / text[k].cap;
const svg = (w, h, body, title = 'Same Set') =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(w)} ${n(h)}" width="${n(w)}" height="${n(h)}" role="img" aria-label="${title}"><title>${title}</title>${body}</svg>\n`;

// ---- lockups. Clear space is one line thickness on every side ----
const P = T;
const horizontal = (tone) => {
  const cap = 31,
    x = P + W + 16;
  return svg(
    x + width('name', cap) + P,
    H + 2 * P,
    mark(tone, P, P, H) + words('name', TONES[tone].ink, x, P + H / 2 + cap / 2, cap),
  );
};
const stacked = (tone) => {
  const cap = 22,
    w = width('name', cap),
    total = w + 2 * P;
  return svg(
    total,
    H + 18 + cap + 2 * P,
    mark(tone, total / 2 - W / 2, P, H) + words('name', TONES[tone].ink, P, P + H + 18 + cap, cap),
  );
};
const symbol = (tone) => svg(W + 2 * P, H + 2 * P, mark(tone, P, P, H));
const ground = (id) =>
  `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#121B3A"/><stop offset="1" stop-color="${NAVY}"/></linearGradient></defs>`;
/** The symbol on navy. `share` is its height as part of the tile. */
const tile = (share, rx = 0) => {
  const h = 512 * share;
  return svg(
    512,
    512,
    `${ground('g')}<rect width="512" height="512" ${rx ? `rx="${rx}" ` : ''}fill="url(#g)"/>` +
      mark('dark', 256 - ((h / H) * W) / 2, 256 - h / 2, h),
  );
};
const files = {
  'logo-horizontal-on-dark': horizontal('dark'),
  'logo-horizontal-on-light': horizontal('light'),
  'logo-horizontal-black': horizontal('black'),
  'logo-horizontal-white': horizontal('white'),
  'logo-stacked-on-dark': stacked('dark'),
  'logo-stacked-on-light': stacked('light'),
  'logo-stacked-black': stacked('black'),
  'logo-stacked-white': stacked('white'),
  'symbol-on-dark': symbol('dark'),
  'symbol-on-light': symbol('light'),
  'symbol-black': symbol('black'),
  'symbol-white': symbol('white'),
  'app-icon': tile(0.64, 116),
  favicon: tile(0.84, 96),
  'social-avatar': tile(0.56),
};
const png = (s, file, w, h) =>
  sharp(Buffer.from(s), { density: 288 })
    .resize(w, h, { fit: 'contain', background: '#0000' })
    .png({ compressionLevel: 9 })
    .toFile(file);
for (const [k, s] of Object.entries(files)) {
  writeFileSync(`${OUT}/svg/${k}.svg`, s);
  const wide = k.includes('horizontal');
  await png(s, `${OUT}/png/${k}.png`, wide ? 1600 : 1024, undefined);
}

// ---- the web app ----
writeFileSync(`${WEB}/icon.svg`, files['app-icon']);
writeFileSync(`${WEB}/favicon.svg`, files.favicon);
await png(files['app-icon'], `${WEB}/icon-192.png`, 192);
await png(files['app-icon'], `${WEB}/icon-512.png`, 512);
// Some phones crop these to a circle or round the corners themselves, so they fill the square.
await png(tile(0.5), `${WEB}/icon-maskable.png`, 512);
await sharp(Buffer.from(tile(0.6)), { density: 72 })
  .resize(180)
  .flatten({ background: NAVY })
  .png()
  .toFile(`${WEB}/apple-touch-icon.png`);
await sharp(Buffer.from(tile(0.6)), { density: 288 })
  .resize(1024)
  .flatten({ background: NAVY })
  .png()
  .toFile(`${OUT}/app-icon-1024.png`);
/** An .ico holding PNG images, which every current browser and Windows reads. */
const sizes = [16, 32, 48];
const images = await Promise.all(
  sizes.map((z) => sharp(Buffer.from(files.favicon), { density: 288 }).resize(z).png().toBuffer()),
);
const head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(sizes.length, 4);
let at = head.length;
images.forEach((b, i) => {
  const o = 6 + 16 * i;
  head.writeUInt8(sizes[i], o);
  head.writeUInt8(sizes[i], o + 1);
  head.writeUInt16LE(1, o + 4);
  head.writeUInt16LE(32, o + 6);
  head.writeUInt32LE(b.length, o + 8);
  head.writeUInt32LE(at, o + 12);
  at += b.length;
});
writeFileSync(`${WEB}/favicon.ico`, Buffer.concat([head, ...images]));

// ---- sharing image and banners ----
const banner = (w, h) => {
  const m = h * 0.19,
    cap = h * 0.105,
    x = w * 0.075,
    gap = m * 0.26,
    y = h / 2 - h * 0.05;
  const big = h * 1.5;
  return svg(
    w,
    h,
    `${ground('g')}<rect width="${w}" height="${h}" fill="url(#g)"/><g opacity=".34">${mark('dark', Math.max(w - (big / H) * W * 0.78, x + width('name', cap) + (m / H) * W + gap * 2), h / 2 - big / 2, big)}</g>` +
      mark('dark', x, y - m / 2, m) +
      words('name', '#EEF2FF', x + (m / H) * W + gap, y + cap / 2, cap) +
      words('statement', '#9AA6C8', x, y + m / 2 + h * 0.135, h * 0.037),
  );
};
const jpg = (s, file) => sharp(Buffer.from(s)).flatten({ background: NAVY }).jpeg({ quality: 92 }).toFile(file);
await jpg(banner(1200, 630), `${WEB}/og-image.jpg`);
await jpg(banner(1200, 630), `${OUT}/jpg/social-share-1200x630.jpg`);
await jpg(banner(1600, 500), `${OUT}/jpg/readme-banner.jpg`);
await jpg(banner(1500, 500), `${OUT}/jpg/social-header-1500x500.jpg`);
await sharp(Buffer.from(files['social-avatar']), { density: 288 })
  .resize(1024)
  .flatten({ background: NAVY })
  .jpeg({ quality: 92 })
  .toFile(`${OUT}/jpg/social-avatar.jpg`);

// ---- presentation sheets ----
const place = (s, x, y, h) => {
  const [, w0, h0] = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(s);
  const k = h / h0;
  const body = s.replace(/^<svg[^>]*><title>.*?<\/title>|<\/svg>\s*$/g, '');
  return { w: w0 * k, body: `<g transform="translate(${n(x)} ${n(y)}) scale(${n(k)})">${body}</g>` };
};
const centre = (s, x, y, w, h, size, bg) => {
  const p = place(s, 0, 0, size);
  return (
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${bg}"/>` +
    place(s, x + w / 2 - p.w / 2, y + h / 2 - size / 2, size).body
  );
};
// Each tile gets its own gradient names, or the browser would mix them up.
const own = (s) => {
  const k = `p${++uid}`;
  return s.replaceAll('id="g"', `id="${k}"`).replaceAll('url(#g)', `url(#${k})`);
};
await jpg(
  svg(
    2000,
    1500,
    centre(files['logo-horizontal-on-dark'], 0, 0, 2000, 600, 260, NAVY) +
      centre(files['logo-horizontal-on-light'], 0, 600, 1000, 450, 150, LIGHT) +
      centre(files['logo-stacked-on-dark'], 1000, 600, 500, 450, 260, '#0D1326') +
      centre(files['logo-stacked-on-light'], 1500, 600, 500, 450, 260, '#FFFFFF') +
      centre(files['logo-horizontal-black'], 0, 1050, 500, 450, 74, '#FFFFFF') +
      centre(files['logo-horizontal-white'], 500, 1050, 500, 450, 74, '#1F57E7') +
      centre(own(files['app-icon']), 1000, 1050, 500, 450, 250, LIGHT) +
      centre(own(files.favicon), 1500, 1050, 250, 450, 64, '#FFFFFF') +
      centre(files['symbol-white'], 1750, 1050, 250, 450, 190, '#7657F2'),
  ),
  `${OUT}/jpg/logo-variations.jpg`,
);
// How the mark is made: the two halves apart, then joined.
const piece = (d, fill, x, y, k) => `<path transform="translate(${x} ${y}) scale(${k})" fill="${fill}" d="${d}"/>`;
await jpg(
  svg(
    2000,
    800,
    `<rect width="2000" height="800" fill="${NAVY}"/>` +
      piece(LEFT, '#3D7BFF', 130, 141, 7) +
      piece(RIGHT, '#8F73FF', 480, 141, 7) +
      `<path d="M1010 400h110m-34-34l34 34l-34 34" fill="none" stroke="#9AA6C8" stroke-width="8"/>` +
      mark('dark', 1330, 141, 518),
  ),
  `${OUT}/jpg/logo-construction.jpg`,
);

// ---- the same geometry for the app's own components ----
writeFileSync(
  'apps/web/src/brand-paths.ts',
  `/** Generated by scripts/brand/build.mjs. Do not edit. */\nexport const MARK = { w: ${W}, h: ${H}, left: '${LEFT}', join: '${JOIN}', right: '${RIGHT}' };\nexport const NAME = { w: ${text.name.width}, cap: ${text.name.cap}, d: '${text.name.d}' };\n`,
);
console.log(`${Object.keys(files).length} logo files, each as SVG and PNG.`);
