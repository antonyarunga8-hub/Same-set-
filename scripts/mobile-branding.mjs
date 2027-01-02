// Puts the Same Set icon and launch screen into the phone projects that Capacitor generates. Every image keeps its size.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const sharp = createRequire(new URL('../tests/package.json', import.meta.url))('sharp');
const SVG = 'assets/brand/svg/',
  NAVY = '#060914';
const svg = (f, size) =>
  sharp(readFileSync(SVG + f), { density: 288 }).resize(size, size, { fit: 'contain', background: '#0000' });
/** The symbol centred on a canvas, `share` of its shorter side. */
async function canvas(w, h, share, background) {
  const s = Math.round(Math.min(w, h) * share);
  const img = sharp({ create: { width: w, height: h, channels: 4, background } }).composite([
    { input: await svg('symbol-on-dark.svg', s).png().toBuffer() },
  ]);
  return background === NAVY ? sharp(await img.png().toBuffer()).flatten({ background: NAVY }) : img;
}
const images = (dir) =>
  readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && e.name.endsWith('.png'))
    .map((e) => `${e.parentPath}/${e.name}`.replaceAll('\\', '/'));
let n = 0;
const res = 'apps/mobile/android/app/src/main/res';
if (existsSync(res)) {
  for (const f of images(res)) {
    const { width: w, height: h } = await sharp(readFileSync(f)).metadata();
    const name = f.split('/').at(-1);
    let out;
    if (name === 'ic_launcher.png') out = svg('app-icon.svg', w);
    else if (name === 'ic_launcher_round.png') {
      const c = Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${w}"><circle cx="${w / 2}" cy="${w / 2}" r="${w / 2}"/></svg>`,
      );
      out = sharp(await svg('social-avatar.svg', w).png().toBuffer()).composite([{ input: c, blend: 'dest-in' }]);
    } else if (name === 'ic_launcher_foreground.png') out = await canvas(w, h, 0.5, '#0000');
    else if (name.startsWith('splash')) out = await canvas(w, h, 0.34, NAVY);
    else continue;
    writeFileSync(f, await out.png().toBuffer());
    n++;
  }
  const bg = `${res}/values/ic_launcher_background.xml`;
  if (existsSync(bg)) writeFileSync(bg, readFileSync(bg, 'utf8').replace(/#[0-9A-Fa-f]{6,8}/, NAVY));
  // The newer launcher icon may use a drawn background and foreground. Point both at ours.
  for (const k of ['ic_launcher', 'ic_launcher_round']) {
    const x = `${res}/mipmap-anydpi-v26/${k}.xml`;
    if (existsSync(x))
      writeFileSync(
        x,
        readFileSync(x, 'utf8')
          .replace(/@drawable\/ic_launcher_background/g, '@color/ic_launcher_background')
          .replace(/@drawable\/ic_launcher_foreground/g, '@mipmap/ic_launcher_foreground'),
      );
  }
}
const ios = 'apps/mobile/ios/App/App/Assets.xcassets';
if (existsSync(ios))
  for (const f of images(ios)) {
    const { width: w, height: h } = await sharp(readFileSync(f)).metadata();
    const out = f.includes('AppIcon')
      ? sharp(readFileSync('assets/brand/app-icon-1024.png')).resize(w, h).removeAlpha()
      : await canvas(w, h, 0.2, NAVY);
    writeFileSync(f, await out.png().toBuffer());
    n++;
  }
console.log(`${n} phone images branded.`);
if (!n) process.exit(1);
