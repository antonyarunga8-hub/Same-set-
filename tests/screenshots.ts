/** Captures the JPEG screenshots from the running app with synthetic fixtures, and writes assets/INDEX.md. */
import { chromium, type Page } from '@playwright/test';
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import sharp from 'sharp';
import { seed } from './fixtures';
import { ok, PASSWORD } from './helpers';

const root = resolve(import.meta.dirname, '..'),
  out = (p: string) => join(root, 'assets/screenshots', p);
const s = await seed();
const browser = await chromium.launch();
const B = 'http://localhost:5273';
let n = 0;
async function open(email: string | null, mobile = false) {
  const c = await browser.newContext({
    baseURL: B,
    colorScheme: 'dark',
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    deviceScaleFactor: mobile ? 2 : 1,
  });
  const p = await c.newPage();
  p.setDefaultTimeout(90_000);
  if (email) {
    await p.goto('/login');
    await p.getByLabel('Email').fill(email);
    await p.getByLabel('Password').fill(PASSWORD);
    await p.getByRole('button', { name: 'Sign in' }).click();
    await p.waitForURL(/\/app/);
  }
  return p;
}
async function shot(p: Page, path: string, file: string, ready: string | RegExp, then?: (p: Page) => Promise<unknown>) {
  await p.goto(path);
  await p.getByText(ready).first().waitFor();
  await p.getByText('Loading', { exact: true }).first().waitFor({ state: 'detached' });
  if (then) await then(p);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(700);
  mkdirSync(dirname(out(file)), { recursive: true });
  await p.screenshot({ path: out(file), type: 'jpeg', quality: 88 });
  n++;
  console.log(file);
}

const pub = await open(null),
  fan = await open(s.amara.email),
  art = await open(s.o1.email),
  adm = await open(s.admin.email),
  ph = await open(s.amara.email, true);
await shot(pub, '/', 'web/homepage.jpg', 'Start your wallet');
await shot(pub, '/register', 'web/registration.jpg', 'Create account');
await shot(pub, '/events', 'web/concert-discovery.jpg', 'Paper Tide: harbour date');
await shot(pub, '/artists/ondine-marrow', 'web/artist-profile.jpg', 'Autograph editions');
await shot(pub, `/verify/${s.autographId}`, 'web/autograph-verification.jpg', 'This autograph is genuine');
await shot(fan, '/app', 'fan-dashboard/fan-dashboard.jpg', 'Recent nights');
await shot(fan, '/app/wallet', 'concert-wallet/concert-wallet-dashboard.jpg', 'Copper Evening');
await shot(
  fan,
  `/app/wallet/${s.walletCardId}`,
  'concert-wallet/concert-memory-with-autograph.jpg',
  'Artist-authenticated',
);
await shot(fan, '/app/wallet', 'concert-wallet/lifetime-music-timeline.jpg', 'Copper Evening', (p) =>
  p.getByRole('button', { name: 'Timeline' }).click(),
);
await shot(fan, '/app/people', 'ai-matching/music-and-humour-matching.jpg', /% match|You both love/);
await shot(fan, '/app/people', 'social-connections/connections.jpg', 'Connections', (p) =>
  p.getByRole('button', { name: 'Connections' }).click(),
);
await shot(fan, `/app/messages/${s.jonas.uid}`, 'social-connections/messages.jpg', 'Amateur');
await shot(fan, '/app/community', 'social-connections/community-feed.jpg', 'eleven minutes');
await shot(art, `/studio/${s.a1}`, 'artist-dashboard/artist-dashboard.jpg', 'autographs issued');
await shot(art, `/studio/${s.a1}/signing/${s.s1.sessionId}`, 'autograph-studio/signing-table.jpg', 'In line');
await shot(
  art,
  `/studio/${s.a1}/signing/${s.s1.sessionId}`,
  'autograph-studio/signing-an-autograph.jpg',
  'In line',
  async (p) => {
    await p.getByRole('button', { name: 'Sign', exact: true }).first().click();
    const b = (await p.getByLabel('Signature area').boundingBox())!;
    await p.mouse.move(b.x + 50, b.y + b.height * 0.55);
    await p.mouse.down();
    for (let i = 0; i < 90; i++)
      await p.mouse.move(
        b.x + 50 + (i * (b.width - 120)) / 90,
        b.y + b.height * (0.5 + 0.3 * Math.sin(i / 5) * (1 - i / 130)),
      );
    await p.mouse.up();
  },
);
await shot(art, `/studio/${s.a1}/issued`, 'autograph-studio/issued-autographs.jpg', 'Export CSV');
await shot(adm, '/admin', 'admin/admin-overview.jpg', 'New members, last 30 days');
await shot(adm, '/admin/verification', 'admin/artist-verification.jpg', 'Halloway Static');
await shot(adm, '/admin/moderation', 'admin/moderation-queue.jpg', 'Dismiss');
await shot(adm, '/admin/runs', 'admin/automation-runs.jpg', /delivered|Succeeded/);
await shot(adm, '/admin/ai', 'admin/ai-marketing-team.jpg', 'AI is not connected');
await shot(adm, '/admin/r/crm', 'crm/relationships.jpg', 'The Lantern Room');
await shot(adm, '/admin/r/content', 'cms/content-list.jpg', 'How signing tables work');
await shot(adm, '/admin/r/content', 'cms/content-editor.jpg', 'How signing tables work', async (p) => {
  await p.getByRole('button', { name: 'Three ways to remember a concert' }).click();
  await p.getByLabel('Slug').waitFor();
});
await shot(adm, '/admin/r/campaigns', 'crm/campaigns.jpg', 'Founding artists');
await shot(adm, '/admin/r/calendar', 'crm/marketing-calendar.jpg', /2027/);
await shot(ph, '/app', 'mobile/mobile-home.jpg', 'Hello, Amara');
await shot(ph, '/app/wallet', 'mobile/mobile-wallet.jpg', 'Copper Evening');
await shot(ph, `/app/wallet/${s.walletCardId}`, 'mobile/mobile-concert-card.jpg', 'Download');
const light = await open(s.amara.email);
await light.evaluate(() => localStorage.setItem('theme', 'light'));
await shot(light, '/app/wallet', 'concert-wallet/concert-wallet-light-theme.jpg', 'Copper Evening');
const dl = light.waitForEvent('download');
await light.goto(`/app/wallet/${s.walletCardId}`);
await light.getByRole('button', { name: 'Download' }).click();
mkdirSync(join(root, 'assets/wallet-cards'), { recursive: true });
await sharp(await (await dl).path())
  .flatten({ background: '#060914' })
  .jpeg({ quality: 90 })
  .toFile(join(root, 'assets/wallet-cards/shared-concert-card.jpg'));
await browser.close();
const csv = await ok(s.admin, 'GET', '/staff/r/calendar?format=csv'),
  ics = await ok(s.admin, 'GET', '/staff/r/calendar?format=ics');
mkdirSync(join(root, 'assets/marketing'), { recursive: true });
writeFileSync(join(root, 'assets/marketing/same-set-calendar-2027-h1.csv'), csv);
writeFileSync(join(root, 'assets/marketing/same-set-calendar-2027-h1.ics'), ics);

const walk = (d: string): string[] =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
const rowsOut: string[] = [];
for (const f of walk(join(root, 'assets'))
  .filter((x) => /\.(jpg|png|svg)$/.test(x))
  .sort()) {
  const m = await sharp(f).metadata();
  const r = f.slice(root.length + 8).replaceAll('\\', '/');
  rowsOut.push(
    `| [${r}](${r}) | ${m.format} | ${m.width} x ${m.height} | ${Math.round(statSync(f).size / 1024)} KB | ${r.startsWith('screenshots') ? 'Captured from the running app with synthetic data' : r.startsWith('wallet') ? 'Exported by the app itself' : 'Drawn for this project'} |`,
  );
}
writeFileSync(
  join(root, 'assets/INDEX.md'),
  `# Assets\n\nEvery image was made for this project. There are no stock photographs, artist likenesses or third-party images. Ownership and licence: the repository owner, all rights reserved until they choose a licence.\n\nScreenshots show a test environment. Every person, artist and event in them is synthetic.\n\n| File | Format | Size in pixels | File size | Source |\n|---|---|---|---|---|\n${rowsOut.join('\n')}\n\nFonts: Anybody and Familjen Grotesk, both under the SIL Open Font License 1.1, installed from npm. Interface icons: Lucide, ISC licence.\n`,
);
console.log(`${n} screenshots.`, existsSync(join(root, 'assets/INDEX.md')));
process.exit(0);
