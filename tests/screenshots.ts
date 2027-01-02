/**
 * Captures the main JPEG library from the running app. Nothing is invented to fill the screens: a new member, a new
 * member of staff and a new artist account are created, and every other screen shows its real empty state.
 * Each page is also checked for sideways scrolling, script errors and failed loads at every width it is opened in.
 */
import { chromium, type Page } from '@playwright/test';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import sharp from 'sharp';
import { createUser, grant, makeArtist, ok, PASSWORD, reset } from './helpers';

const root = resolve(import.meta.dirname, '../assets/screenshots');
const SIZES = { desktop: [1440, 900, 1.5], mobile: [390, 844, 2] } as const;
type Size = keyof typeof SIZES;
type State = 'Working' | 'Partly working';
const log: { file: string; area: string; view: string; state: State; note: string }[] = [];
const faults: string[] = [];

await reset();
const admin = await createUser('test_admin', { displayName: 'Test Admin' });
await grant(admin, 'super_admin');
const fan = await createUser('test_fan', { displayName: 'Test Fan' });
const fresh = await createUser('test_new', { register: false });

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
async function open(email: string | null, size: Size, theme = 'dark') {
  const [width, height, deviceScaleFactor] = SIZES[size];
  const c = await browser.newContext({
    baseURL: 'http://localhost:5273',
    viewport: { width, height },
    deviceScaleFactor,
    isMobile: size === 'mobile',
  });
  await c.addInitScript((t) => localStorage.setItem('theme', t), theme);
  const p = await c.newPage();
  p.setDefaultTimeout(90_000);
  p.on('pageerror', (e) => faults.push(`${p.url()} ${size}: ${e.message}`));
  if (email) {
    await p.goto('/login');
    await p.getByLabel('Email').fill(email);
    await p.getByLabel('Password').fill(PASSWORD);
    await p.getByRole('button', { name: 'Sign in' }).click();
    await p.waitForURL(/\/(app|welcome)/);
  }
  return p;
}
async function settle(p: Page, size: Size) {
  await p.locator('h1, h2').first().waitFor();
  await p.waitForFunction(
    () => !Array.from(document.querySelectorAll('[role=status]')).some((x) => x.textContent === 'Loading'),
  );
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(900);
  // A phone zooms out to fit a page that is too wide, so compare with the width we asked for.
  const bad = await p.evaluate(
    (width) => ({
      wide: document.documentElement.scrollWidth - width,
      failed: /That did not load|Something broke/.test(document.body.innerText),
    }),
    SIZES[size][0],
  );
  if (bad.wide > 0) faults.push(`${p.url()} ${size}: ${bad.wide}px too wide`);
  if (bad.failed) faults.push(`${p.url()} ${size}: failed to load`);
}
async function shot(
  p: Page,
  size: Size,
  path: string | null,
  name: string,
  area: string,
  o: { then?: (p: Page) => Promise<unknown>; state?: State; note?: string } = {},
) {
  if (path) await p.goto(path);
  await settle(p, size);
  if (o.then) {
    await o.then(p);
    await settle(p, size);
  }
  const file = `${name}-${size}.jpg`;
  mkdirSync(dirname(join(root, file)), { recursive: true });
  await p.screenshot({ path: join(root, file), type: 'jpeg', quality: 88 });
  log.push({ file, area, view: SIZES[size].slice(0, 2).join(' x '), state: o.state ?? 'Working', note: o.note ?? '' });
  console.log(file);
}
type Row = [path: string, name: string, area: string, o?: Parameters<typeof shot>[5]];
/** The same pages on a computer and a phone. */
async function both(email: string | null, rows: Row[]) {
  for (const size of ['desktop', 'mobile'] as const) {
    const p = await open(email, size);
    for (const [path, name, area, o] of rows) await shot(p, size, path, name, area, o);
    await p.context().close();
  }
}
const tab = (name: string) => (p: Page) => p.getByRole('button', { name, exact: true }).click();

const OFF = (note: string): { state: State; note: string } => ({ state: 'Partly working', note });
await both(null, [
  ['/', 'web/homepage', 'Homepage', { note: 'The card is the built-in sample' }],
  ['/register', 'web/registration', 'Registration'],
  ['/login', 'web/sign-in', 'Sign in'],
  ['/stories', 'web/stories', 'Stories', { note: 'Nothing published' }],
  ['/verify', 'web/verify-an-autograph', 'Autograph verification'],
  ['/help', 'web/help', 'Help'],
  ['/help/verifying-autographs', 'web/help-guide', 'Help'],
  ['/no-such-page', 'web/page-not-found', 'Error page'],
  ['/events', 'event-discovery/event-discovery', 'Event discovery', { note: 'No events listed' }],
  ['/artists', 'artist-profiles/artist-directory', 'Artist profiles', { note: 'No artists yet' }],
]);
const light = await open(null, 'desktop', 'light');
await shot(light, 'desktop', '/', 'web/homepage-light', 'Homepage', { note: 'Light theme' });
for (const size of ['desktop', 'mobile'] as const)
  await shot(await open(fresh.email, size), size, '/welcome', 'web/onboarding', 'Onboarding', {
    note: 'First sign-in',
  });

await both(fan.email, [
  ['/app', 'fan-dashboard/fan-dashboard', 'Fan dashboard', { note: 'A new account' }],
  ['/app/profile', 'fan-dashboard/profile', 'Fan profile'],
  ['/app/settings', 'fan-dashboard/settings', 'Settings and privacy'],
  ['/app/notifications', 'fan-dashboard/notifications', 'Notifications', { note: 'None yet' }],
  ['/app/support', 'fan-dashboard/support', 'Support'],
  ['/app/wallet', 'concert-wallet/concert-wallet', 'Concert wallet', { note: 'An empty wallet' }],
  [
    '/app/wallet/new',
    'concert-wallet/concert-card',
    'Collectible concert card',
    { note: 'Live preview, nothing typed in' },
  ],
  ['/app/people', 'ai-matching/ai-matching', 'Music matching', { note: 'Off until the member turns it on' }],
  ['/app/people', 'social-connections/connections', 'Connections', { then: tab('Connections'), note: 'None yet' }],
  ['/app/community', 'social-connections/community', 'Community', { note: 'No posts' }],
  ['/app/messages', 'messaging/messages', 'Messages', { note: 'No conversations' }],
  ['/studio/apply', 'artist-dashboard/artist-application', 'Artist application'],
  ['/app/music', 'music/connected-music', 'Connected music', OFF('No Spotify or Apple Music keys')],
  ['/app/music/analytics', 'music/listening-analytics', 'Listening analytics', { note: 'No history file added' }],
  ['/app/music/privacy', 'music/match-and-privacy', 'Match and music privacy', { note: 'Everything starts off' }],
  ['/app/pay', 'payments/same-set-wallet', 'Same Set Wallet', OFF('No payment keys, and nothing for sale')],
  ['/app/academy', 'academy/academy-home', 'Academy', { note: 'No course has been checked and opened' }],
  ['/app/academy/me', 'academy/my-learning', 'Student dashboard', { note: 'A new learner' }],
  ['/app/academy/artist', 'academy/artist-development', 'Artist development', { note: 'A new learner' }],
  ['/app/academy/sounds', 'academy/sound-library', 'Sound library', { note: 'The sounds that ship with the app' }],
  ['/verify/certificate/AAAAAAAAAAAA', 'academy/certificate-check', 'Certificate check', { note: 'A code nobody has' }],
]);
// Real sound: two of the practice tracks that ship with the app, playing together.
for (const size of ['desktop', 'mobile'] as const) {
  const p = await open(fan.email, size);
  await shot(p, size, '/app/dj', 'dj-studio/dj-studio', 'DJ Studio', { note: 'Before sound is switched on' });
  await shot(p, size, null, 'dj-studio/decks-and-mixer', 'DJ Studio', {
    note: 'Two built-in practice tracks, really playing',
    then: async (p) => {
      await p.getByRole('button', { name: 'Open the studio' }).click();
      for (const [d, t] of [
        ['A', 'Harbour Lights'],
        ['B', 'Night Bus'],
      ]) {
        await p.getByRole('button', { name: `Load deck ${d}` }).click();
        await p
          .getByRole('dialog')
          .getByRole('listitem')
          .filter({ hasText: t })
          .getByRole('button', { name: 'Load' })
          .click();
        await p.getByTestId(`bpm-${d}`).waitFor();
        await p.getByRole('button', { name: `Play deck ${d}` }).click();
      }
      await p.getByRole('button', { name: 'Sync deck B' }).click();
      await p.waitForTimeout(4000);
      await p.evaluate(() => scrollTo(0, 0));
    },
  });
  if (size === 'desktop')
    await shot(p, size, null, 'dj-studio/mixer', 'DJ Studio', {
      note: 'The same mix, further down the page',
      then: (p) =>
        p
          .getByRole('heading', { name: 'Mixer' })
          .evaluate((e) => scrollTo(0, e.getBoundingClientRect().top + scrollY - 90)),
    });
  await p.context().close();
}
// Matching turned on, with nobody else to match with.
const settings = (await ok(fan, 'GET', '/me')).settings;
await ok(fan, 'PUT', '/me/settings', { ...settings, discoverable: true });
await both(fan.email, [
  ['/app/people', 'ai-matching/matching-on', 'Music matching', { note: 'Turned on, nobody to match with' }],
]);

// Staff screens: first as they arrive, then with the built-in automations and the real 26-week plan installed.
await ok(admin, 'POST', '/staff/automations/install');
await ok(admin, 'POST', '/staff/calendar/install');
await ok(admin, 'POST', '/staff/academy/install');
const AI: { state: State; note: string } = {
  state: 'Partly working',
  note: 'No AI key connected. Live output is untested',
};
await both(admin.email, [
  ['/admin', 'admin/admin-overview', 'Admin overview', { note: 'Counts are the test accounts' }],
  ['/admin/verification', 'admin/artist-verification', 'Artist verification', { note: 'No applications' }],
  ['/admin/autographs', 'admin/autograph-oversight', 'Autograph oversight', { note: 'None issued' }],
  ['/admin/moderation', 'admin/moderation', 'Moderation', { note: 'Nothing reported' }],
  ['/admin/people', 'admin/people-and-roles', 'People and roles'],
  ['/admin/audit', 'admin/audit-log', 'Audit log'],
  ['/admin/r/events', 'admin/events', 'Event management', { note: 'None' }],
  ['/admin/r/venues', 'admin/venues', 'Venue management', { note: 'None' }],
  ['/admin/r/tickets', 'crm/support-desk', 'Support desk', { note: 'No tickets' }],
  ['/admin/r/crm', 'crm/relationships', 'CRM', { note: 'No records' }],
  ['/admin/r/content', 'cms/content', 'CMS', { note: 'No entries' }],
  ['/admin/media', 'cms/media-library', 'CMS media library', { note: 'No images' }],
  ['/admin/r/campaigns', 'marketing/campaigns', 'Campaigns', { note: 'None' }],
  [
    '/admin/r/calendar',
    'marketing/marketing-calendar',
    'Marketing calendar',
    { note: 'The 26-week plan that ships with the app' },
  ],
  ['/admin/ai', 'marketing/ai-marketing-team', 'AI marketing team', AI],
  ['/admin/r/automations', 'automation/automations', 'Automations', { note: 'The automations that ship with the app' }],
  ['/admin/runs', 'automation/automation-runs', 'Automation runs'],
  ['/admin/music', 'admin/music-connections', 'Music connections', OFF('No keys')],
  ['/admin/finance', 'admin/finance', 'Financial administration', OFF('No payment keys, no payments')],
  ['/admin/r/offers', 'admin/plans-and-prices', 'Plans and prices', { note: 'None. No price is built in' }],
  ['/admin/academy', 'academy/instructor-dashboard', 'Instructor dashboard', { note: 'No work waiting' }],
  [
    '/admin/academy/courses',
    'academy/curriculum',
    'Academy CMS',
    { note: 'The seven courses that ship with the app, waiting for review' },
  ],
  [
    '/admin/academy/courses/dj-foundations',
    'academy/course-editor',
    'Academy CMS',
    { note: 'A course that ships with the app' },
  ],
  ['/admin/academy/certificates', 'academy/certificates', 'Certificates', { note: 'None asked for' }],
  ['/admin/academy/results', 'academy/academy-results', 'Academy analytics', { note: 'Nobody has joined' }],
  ['/admin/academy/sound', 'academy/add-a-sound', 'Asset library', { note: 'A blank form' }],
]);
const ed = await open(admin.email, 'desktop');
await shot(ed, 'desktop', '/admin/r/content', 'cms/content-editor', 'CMS editor', {
  then: (p) => p.getByRole('button', { name: /^New / }).first().click(),
  note: 'A blank entry',
});
await shot(ed, 'desktop', '/admin/r/crm', 'crm/new-relationship', 'CRM editor', {
  then: (p) => p.getByRole('button', { name: /^New / }).first().click(),
  note: 'A blank record',
});

// The studio opens only for a verified artist, so a test account goes through the real application and approval.
// It is created last, so it appears in none of the pictures above.
const person = await createUser('test_artist', { displayName: 'Test Artist' });
const aid = await makeArtist(person, admin, 'Test Artist', 'test-artist');
const TEST = 'Test account in an isolated test environment, not a real artist';
await both(person.email, [
  [`/studio/${aid}`, 'artist-dashboard/artist-dashboard', 'Artist dashboard', { note: TEST }],
  [`/studio/${aid}/events`, 'artist-dashboard/artist-events', 'Artist events', { note: TEST }],
  [`/studio/${aid}/news`, 'artist-dashboard/artist-news', 'Artist news', { note: TEST }],
  [
    `/studio/${aid}/earnings`,
    'artist-dashboard/artist-earnings',
    'Artist earnings',
    { state: 'Partly working', note: `${TEST}. No payment keys` },
  ],
  [`/studio/${aid}/team`, 'artist-dashboard/artist-team', 'Artist team', { note: TEST }],
  [`/studio/${aid}/profile`, 'artist-dashboard/artist-profile-editor', 'Artist profile editor', { note: TEST }],
  [`/studio/${aid}/signing`, 'autograph-studio/autograph-studio', 'Autograph studio', { note: TEST }],
  [`/studio/${aid}/requests`, 'autograph-studio/autograph-requests', 'Autograph requests', { note: TEST }],
  [`/studio/${aid}/issued`, 'autograph-studio/issued-autographs', 'Issued autographs', { note: TEST }],
  ['/artists/test-artist', 'artist-profiles/artist-profile', 'Artist profile', { note: TEST }],
]);
await browser.close();

// The pictures on the front page, and the phone set.
const copy = (from: string, to: string, area?: string) => {
  mkdirSync(dirname(join(root, to)), { recursive: true });
  copyFileSync(join(root, from), join(root, to));
  const l = log.find((x) => x.file === from)!;
  log.push({ ...l, file: to, area: area ?? l.area });
};
for (const [i, f] of [
  'web/homepage',
  'fan-dashboard/fan-dashboard',
  'concert-wallet/concert-wallet',
  'concert-wallet/concert-card',
  'autograph-studio/autograph-studio',
  'artist-dashboard/artist-dashboard',
  'ai-matching/ai-matching',
  'social-connections/connections',
  'event-discovery/event-discovery',
  'admin/admin-overview',
  'dj-studio/decks-and-mixer',
  'academy/sound-library',
  'music/connected-music',
  'payments/same-set-wallet',
].entries())
  copy(`${f}-desktop.jpg`, `featured/${String(i + 1).padStart(2, '0')}-${f.split('/')[1]}.jpg`);
for (const f of [
  'web/homepage',
  'fan-dashboard/fan-dashboard',
  'concert-wallet/concert-wallet',
  'concert-wallet/concert-card',
  'messaging/messages',
])
  copy(`${f}-mobile.jpg`, `mobile/${f.split('/')[1]}-mobile.jpg`);

const date = new Date().toISOString().slice(0, 10);
const rows = await Promise.all(
  log
    .sort((a, b) => a.file.localeCompare(b.file))
    .map(async (l) => {
      const m = await sharp(join(root, l.file)).metadata();
      if (m.format !== 'jpeg') throw new Error(`${l.file} is not a JPEG`);
      return `| [${l.file}](${l.file}) | ${l.area} | ${l.view} | ${m.width} x ${m.height} | ${date} | ${l.state} | ${l.note} |`;
    }),
);
writeFileSync(join(root, 'library.json'), JSON.stringify({ date, rows }, null, 1) + '\n');
console.log(`${log.length} library screenshots.`);
if (faults.length) {
  console.error(`Problems found:\n${[...new Set(faults)].join('\n')}`);
  process.exit(1);
}
process.exit(0);
