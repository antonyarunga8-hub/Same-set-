import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { PRACTICE_TRACKS, renderTrack, wav } from '@same-set/core';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createUser, grant, ok, PASSWORD, patchDoc, readDoc, reset, type TestUser } from '../helpers';
import { startProviders, stopProviders, stub } from '../providers';

/** Music, payments, the Academy and the studio through the real interface. Providers are local stand-ins. */
test.describe.configure({ mode: 'serial' });
test.use({ launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } });
let root: TestUser, fan: TestUser, pal: TestUser, checker: TestUser, teacher: TestUser;
const errors: string[] = [];
const SHOTS = process.env.SHOTS;
/** With SHOTS set to a folder, the same journeys also take the guides' pictures. */
async function shot(p: Page, name: string) {
  if (!SHOTS) return;
  await p.locator('h1, h2').first().waitFor();
  await expect(p.getByText('Loading', { exact: true })).toHaveCount(0);
  // The accessibility check leaves the keyboard on the first link. Put the page back as a person would see it.
  await p.evaluate(async () => {
    if (!document.querySelector('dialog[open]')) {
      (document.activeElement as HTMLElement | null)?.blur();
      scrollTo(0, 0);
    }
    await document.fonts.ready;
  });
  await p.waitForTimeout(700);
  mkdirSync(dirname(join(SHOTS, name)), { recursive: true });
  await p.screenshot({ path: join(SHOTS, `${name}.jpg`), type: 'jpeg', quality: 88 });
}
async function as(browser: Browser, u: TestUser, path: string, size = { width: 1360, height: 850 }) {
  const page = await (
    await browser.newContext({ baseURL: 'http://localhost:5273', colorScheme: 'dark', viewport: size })
  ).newPage();
  page.on('pageerror', (e) => errors.push(`${page.url()}: ${e.message}`));
  await page.goto(`/login?next=${encodeURIComponent(path)}`);
  await page.getByLabel('Email', { exact: true }).fill(u.email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(path));
  return page;
}
/** No serious accessibility fault, and no sideways scrolling. */
async function sound(p: Page) {
  const r = await new AxeBuilder({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(
    r.violations.map(
      (v) =>
        `${v.id}: ${v.nodes
          .slice(0, 3)
          .map((n) => `${n.target} ${n.failureSummary}`)
          .join(' | ')}`,
    ),
    p.url(),
  ).toEqual([]);
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    `${p.url()} scrolls sideways`,
  ).toBeLessThanOrEqual(0);
  const spills = await p.evaluate(() =>
    Array.from(document.querySelectorAll('[data-stat]'))
      .filter((e) => e.scrollWidth > e.clientWidth)
      .map((e) => e.textContent),
  );
  expect(spills, `${p.url()} has figures wider than their column`).toEqual([]);
}
const plays = (who: string, n: number, from: number) =>
  Array.from({ length: n }, (_, i) => ({
    ts: new Date(Date.UTC(2026, 10, 1 + ((i * 7) % 56), 5 + ((i * 5) % 17), i % 60)).toISOString(),
    ms_played: 150_000 + ((i * 7919) % 120_000),
    master_metadata_track_name: `Fixture song ${(i + from) % 9}`,
    master_metadata_album_artist_name: who,
    ip_addr: '203.0.113.9',
  }));

test.beforeAll(async () => {
  test.setTimeout(240_000);
  await reset();
  await startProviders();
  [root, fan, pal, checker, teacher] = (await Promise.all([
    createUser('q_root', { displayName: 'Ada Admin' }),
    createUser('q_fan', { displayName: 'Fay Synthetic' }),
    createUser('q_pal', { displayName: 'Bo Synthetic' }),
    createUser('q_checker', { displayName: 'Chi Checker' }),
    createUser('q_teacher', { displayName: 'Tia Teacher' }),
  ])) as [TestUser, TestUser, TestUser, TestUser, TestUser];
  await grant(root, 'super_admin');
  await grant(checker, 'academy_reviewer');
  await grant(teacher, 'instructor');
});
test.afterAll(async () => {
  await stopProviders();
  expect(errors).toEqual([]);
});

test('a fan connects Spotify and sees each step answer', async ({ browser }) => {
  const p = await as(browser, fan, '/app/music');
  await p.route(/127\.0\.0\.1:5310\/authorize/, (r) =>
    r.fulfill({
      status: 302,
      headers: {
        location: `http://localhost:5273/app/music/spotify?code=good-code&state=${new URL(r.request().url()).searchParams.get('state')}`,
      },
    }),
  );
  await shot(p, 'music/connect-a-service');
  await sound(p);
  await p.locator('section', { hasText: 'Spotify' }).first().getByRole('button', { name: 'Connect' }).click();
  await expect(p.getByText('We cannot get')).toBeVisible();
  await shot(p, 'music/choose-to-connect');
  stub.down.add('recently-played');
  await p.getByRole('button', { name: 'Continue to Spotify' }).click();
  await expect(p.getByRole('heading', { name: 'Partly synced' })).toBeVisible();
  await shot(p, 'music/partly-synced');
  stub.down.clear();
  await p.getByRole('button', { name: 'Try again' }).click();
  await expect(p.getByRole('heading', { name: 'Spotify is in phase' })).toBeVisible();
  await shot(p, 'music/synced');
  await sound(p);
  await p.getByRole('button', { name: 'Done' }).click();
  await expect(p.getByText('Fixture Listener')).toBeVisible();
});
test('Apple Music connects through MusicKit', async ({ browser }) => {
  const p = await as(browser, fan, '/app/music');
  await p.route('https://js-cdn.music.apple.com/**', (r) =>
    r.fulfill({
      contentType: 'text/javascript',
      body: `window.MusicKit={configure:async()=>{},getInstance:()=>({authorize:async()=>'fixture-user-token',unauthorize:async()=>{}})};document.dispatchEvent(new Event('musickitloaded'))`,
    }),
  );
  await p.locator('section', { hasText: 'Apple Music' }).getByRole('button', { name: 'Connect' }).first().click();
  await p.getByRole('button', { name: 'Continue to Apple Music' }).click();
  await expect(p.getByRole('heading', { name: 'Apple Music is in phase' })).toBeVisible();
  await p.getByRole('button', { name: 'Done' }).click();
  await shot(p, 'music/apple-music-connected');
});
test('listening is counted from the file, without the private parts of it', async ({ browser }) => {
  const p = await as(browser, fan, '/app/music');
  let sent = '';
  p.on('request', (r) => r.url().includes('/music/import') && (sent += r.postData() ?? ''));
  const rows = [...plays('Ayub Ogada', 90, 0), ...plays('Eric Wainaina', 50, 3), ...plays('Suzanna Owiyo', 30, 5)];
  await p.getByLabel('Add files').setInputFiles({
    name: 'Streaming_History_Audio_2026.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(rows)),
  });
  await expect(p.getByText(/170 added/)).toBeVisible();
  expect(sent).not.toContain('203.0.113.9');
  await p.goto('/app/music/analytics');
  await p.getByLabel('Period').selectOption('all');
  await expect(p.getByText('hours heard')).toBeVisible();
  const hours = rows.reduce((n, x) => n + x.ms_played, 0) / 36e5;
  await expect(p.getByText(String(Math.round(hours * 10) / 10), { exact: true }).first()).toBeVisible();
  await expect(p.getByText('90 plays', { exact: false }).first()).toBeVisible();
  await p.getByLabel('Period').selectOption('90');
  await expect(p.getByText('Listening time')).toBeVisible();
  const chart = p.getByRole('group', { name: /Listening time/ });
  await chart.focus();
  await p.keyboard.press('ArrowRight');
  await expect(p.getByText(/Week of .* hours/)).toBeVisible();
  await shot(p, 'music/listening-analytics');
  await sound(p);
});
test('Match uses only what both people switched on, and explains itself', async ({ browser }) => {
  for (const u of [fan, pal]) {
    const me = await ok(u, 'GET', '/me');
    await ok(u, 'PUT', '/me/settings', { ...me.settings, discoverable: true, profileVisibility: 'public' });
  }
  await ok(pal, 'POST', '/music/import', {
    source: 'spotify_file',
    plays: plays('Ayub Ogada', 40, 0).map((x) => ({
      t: x.ts,
      ms: x.ms_played,
      a: x.master_metadata_album_artist_name,
      n: x.master_metadata_track_name,
    })),
  });
  const p = await as(browser, fan, '/app/people');
  await expect(p.getByText('No matches yet')).toBeVisible();
  const q = await as(browser, pal, '/app/music/privacy');
  for (const x of [p, q]) {
    await x.goto('/app/music/privacy');
    await x.getByLabel('My history files').check();
    await x.getByRole('button', { name: 'Save choices' }).click();
    await expect(x.getByText('Saved.')).toBeVisible();
  }
  await shot(q, 'music/match-choices');
  await sound(q);
  await p.goto('/app/people');
  await expect(p.getByText('Compared with 1 person')).toBeVisible();
  await expect(p.getByText(/Ayub Ogada/).first()).toBeVisible();
  await shot(p, 'music/match-results');
  await sound(p);
});
test('a price is set by staff, paid by the provider’s word, and can be refunded', async ({ browser }) => {
  const p = await as(browser, fan, '/app/pay');
  await expect(p.getByText('No paid plans are offered right now.')).toBeVisible();
  await shot(p, 'payments/nothing-for-sale');
  await sound(p);
  await ok(root, 'POST', '/staff/r/offers', {
    title: 'Fixture plan',
    kind: 'membership',
    status: 'available',
    currency: 'KES',
    price: 250,
    interval: 'month',
    byPaystack: true,
    byMpesa: true,
  });
  await p.reload();
  await p.getByRole('button', { name: 'Choose' }).click();
  await expect(p.getByText(/No automatic|does not renew|Renew by itself/).first()).toBeVisible();
  await shot(p, 'payments/checkout');
  await sound(p);
  await p.getByRole('radio', { name: /M-Pesa/ }).check();
  await p.getByLabel('M-Pesa number').fill('0712345678');
  stub.mpesa = 'wait';
  await p.getByRole('button', { name: /^Pay / }).click();
  await expect(p.getByRole('heading', { name: 'Check your phone' })).toBeVisible();
  await shot(p, 'payments/waiting-for-mpesa');
  stub.mpesa = 'paid';
  await patchDoc(`payments/${p.url().split('/').pop()}`, { checkedAt: '2000-01-01T00:00:00.000Z' });
  await expect(p.getByRole('heading', { name: 'Paid', exact: true })).toBeVisible({ timeout: 40_000 });
  await shot(p, 'payments/receipt');
  await p.getByRole('link', { name: 'Same Set Wallet' }).last().click();
  await expect(p.getByText(/Lasts until/)).toBeVisible();
  await shot(p, 'payments/wallet');
  const s = await as(browser, root, '/admin/finance');
  await s.getByRole('button', { name: 'Refund', exact: true }).click();
  await s.getByLabel('Reason').fill('Asked within a day');
  await s.getByRole('dialog').getByRole('button', { name: 'Refund', exact: true }).click();
  await s.getByRole('button', { name: 'I sent it' }).click();
  await s.getByLabel('M-Pesa transaction code').fill('SKFIXTURE1');
  await s.getByRole('button', { name: 'Record it' }).click();
  await expect(s.getByRole('dialog')).toHaveCount(0);
  await expect(s.getByText('Refunded').first()).toBeVisible();
  await shot(s, 'payments/finance');
  await sound(s);
});
test('a course opens only after someone else checks it', async ({ browser }) => {
  const s = await as(browser, root, '/admin/academy/courses');
  await s.getByRole('button', { name: 'Add starter courses' }).click();
  await expect(s.getByText('Write a song')).toBeVisible();
  await shot(s, 'academy/curriculum');
  const p = await as(browser, fan, '/app/academy');
  await expect(p.getByText('No courses are open yet')).toBeVisible();
  const c = await as(browser, checker, '/admin/academy/courses/songwriting');
  for (const [b, l] of [
    ['Mark as verified', 'How did you check the facts against the sources?'],
    ['Publish to learners', 'Why is it ready?'],
  ] as const) {
    await c.getByRole('button', { name: b }).click();
    await c.getByRole('dialog').getByLabel(l).fill('Fixture check of every source');
    await c.getByRole('dialog').getByRole('button', { name: b }).click();
  }
  await expect(c.getByText('Published', { exact: true }).first()).toBeVisible();
  await c.getByRole('button', { name: /^1\. / }).first().click();
  await shot(c, 'academy/course-editor');
  await sound(c);
  for (const slug of ['dj-foundations', 'music-business'])
    for (const m of ['verify', 'publish'])
      await ok(checker, 'POST', `/staff/academy/courses/${slug}/${m}`, { note: 'Fixture check of every source' });
  await p.reload();
  await expect(p.getByRole('link', { name: /Write a song/ })).toBeVisible();
  await shot(p, 'academy/catalogue');
  await sound(p);
});
test('reading does not count, a failed quiz teaches, and the retake is new', async ({ browser }) => {
  const p = await as(browser, fan, '/app/academy/c/songwriting');
  await p.getByRole('button', { name: 'Join the course' }).click();
  await p.getByRole('link', { name: 'Start', exact: true }).click();
  await expect(p.getByRole('heading', { name: 'Practise' })).toBeVisible();
  await shot(p, 'academy/lesson');
  await sound(p);
  await p.getByLabel('What did you do?').fill('Wrote ten one-line ideas and kept two.');
  await p.getByRole('button', { name: 'Save practice' }).click();
  await expect(p.getByText('20 minutes saved for this lesson.')).toBeVisible();
  await p.goto('/app/academy/c/songwriting');
  await expect(p.getByText('0 of 2 checkpoints passed')).toBeVisible();
  await shot(p, 'academy/course');
  await sound(p);
  const quiz = (await ok(fan, 'GET', '/academy/courses/songwriting')).checkpoints.find(
    (k: any) => k.kind === 'quiz',
  ).id;
  await p.goto(`/app/academy/c/songwriting/k/${quiz}`);
  const answer = async (right: boolean) => {
    const prompts: string[] = [];
    const n = (await ok(fan, 'POST', `/academy/courses/songwriting/quiz/${quiz}`)).id;
    const asked = (await readDoc(`attempts/${n}`)).asked;
    for (const [i, a] of asked.entries()) {
      prompts.push(a.prompt);
      const v = right ? a.answer : a.options ? (a.answer + 1) % a.options.length : a.answer + 50;
      if (a.options) await p.locator(`input[name=q${i}]`).nth(v).check();
      else await p.getByLabel(a.prompt).fill(String(v));
    }
    await p.getByRole('button', { name: 'Hand in' }).click();
    return prompts;
  };
  await p.getByRole('button', { name: 'Start' }).click();
  await shot(p, 'academy/quiz');
  const first = await answer(false);
  await expect(p.getByRole('heading', { name: 'Not shown yet' })).toBeVisible();
  await expect(p.getByRole('heading', { name: 'Before you try again' })).toBeVisible();
  await expect(p.getByText(/You can try again from/)).toBeVisible();
  await shot(p, 'academy/quiz-feedback');
  await sound(p);
  await patchDoc(`attempts/${fan.uid}_songwriting_${quiz}_1`, { submittedAt: '2026-01-01T00:00:00.000Z' });
  await p.reload();
  await p.getByRole('button', { name: 'Try new questions' }).click();
  const second = await answer(true);
  expect(second.filter((x) => first.includes(x))).toEqual([]);
  await expect(p.getByText('Passed', { exact: true })).toBeVisible();
});
test('practical work is reviewed by a person and ends in a sealed certificate', async ({ browser }) => {
  const k = (await ok(fan, 'GET', '/academy/courses/songwriting')).checkpoints.find((x: any) => x.kind === 'practical');
  const p = await as(browser, fan, `/app/academy/c/songwriting/k/${k.id}`);
  if (k.evidence !== 'text') {
    await p.locator('input[type=file]').setInputFiles({
      name: 'song.wav',
      mimeType: 'audio/wav',
      buffer: Buffer.from(wav(renderTrack(PRACTICE_TRACKS[0]!, 22050, { bars: 8, from: 16 }), 22050)),
    });
    await p.getByLabel('I made this, or may share everything in it').check();
  }
  await p
    .getByLabel(/Your work|Notes for the instructor/)
    .fill(
      'Verse one names the ferry and the cold rail. The chorus repeats the promise. I wrote words and melody alone.',
    );
  await p.getByRole('button', { name: 'Hand in' }).click();
  await expect(p.getByText('With an instructor')).toBeVisible();
  const t = await as(browser, teacher, '/admin/academy');
  await shot(t, 'academy/teaching');
  await sound(t);
  await t.getByRole('link', { name: /Write a song/ }).click();
  for (const c of k.criteria) {
    const f = t.getByRole('group', { name: c.text });
    await f.getByLabel('Shown').check();
    await f.getByLabel('What in the work shows this?').fill('Clear in the second verse.');
  }
  await t.getByLabel('Summary for the learner').fill('Strong images. Try a shorter bridge next.');
  await shot(t, 'academy/review');
  await sound(t);
  await t.getByRole('button', { name: 'Send the review' }).click();
  await expect(p.getByText('Strong images. Try a shorter bridge next.')).toBeVisible({ timeout: 30_000 });
  await shot(p, 'academy/work-reviewed');
  await p.goto('/app/academy/c/songwriting');
  await p.getByRole('button', { name: 'Ask for a certificate' }).click();
  await expect(p.getByText('Being checked by a person')).toBeVisible();
  const c = await as(browser, root, '/admin/academy/certificates');
  await c.getByRole('button', { name: 'Issue' }).click();
  await c.getByLabel('What did you check?').fill('Both checkpoints');
  await c.getByRole('dialog').getByRole('button', { name: 'Issue' }).click();
  await c.getByRole('link', { name: 'Open' }).click();
  await expect(c.getByRole('heading', { name: 'Genuine certificate' })).toBeVisible();
  await expect(c.getByText('It is not an accredited qualification.')).toBeVisible();
  await shot(c, 'academy/certificate');
  await sound(c);
  await p.goto('/app/academy/me');
  await expect(p.getByText('Mentoring')).toBeVisible();
  await shot(p, 'academy/my-learning');
  await sound(p);
});
test('the tutor says it is not set up instead of pretending', async ({ browser }) => {
  const p = await as(browser, fan, '/app/academy/c/songwriting/tutor');
  await expect(p.getByText('The tutor is not set up yet')).toBeVisible();
  await p.goto('/app/academy/artist');
  await expect(p.getByText('Ready to release?')).toBeVisible();
  await shot(p, 'academy/artist-development');
  await sound(p);
  await p.goto('/app/academy/sounds');
  await p.getByLabel('Kind').selectOption('midi');
  await expect(p.getByText('4 sounds')).toBeVisible();
  const [d] = await Promise.all([
    p.waitForEvent('download'),
    p.getByRole('button', { name: /Download Harbour Lights/ }).click(),
  ]);
  expect(d.suggestedFilename()).toMatch(/\.mid$/);
  await shot(p, 'academy/sound-library');
  await sound(p);
});
test('a mix is made, recorded, reviewed and kept', async ({ browser }) => {
  const p = await as(browser, fan, '/app/dj');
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
    await expect(p.getByRole('region', { name: `Deck ${d}` }).getByRole('heading', { name: t })).toBeVisible({
      timeout: 40_000,
    });
  }
  await p.getByRole('button', { name: 'Record the mix' }).click();
  await p.getByRole('button', { name: 'Play deck A' }).click();
  await p.keyboard.press('p');
  await expect(p.getByRole('button', { name: 'Pause deck B' })).toBeVisible();
  await p.getByRole('button', { name: 'Sync deck B' }).click();
  await expect(p.getByTestId('bpm-B')).toHaveText('122.0');
  await expect(p.getByTestId('phase')).toHaveText('Beats together');
  await p.waitForTimeout(6000);
  await shot(p, 'dj/decks-and-mixer');
  await sound(p);
  await p.getByRole('button', { name: 'Stop recording' }).click();
  await expect(p.getByText('Your recording')).toBeVisible();
  await p.getByRole('button', { name: 'End and review' }).click();
  await expect(p.getByTestId('score')).toContainText('of 100');
  await shot(p, 'dj/session-review');
  await p.getByRole('button', { name: 'Keep practising' }).click();
  // Another device sees the same record.
  const other = await as(browser, fan, '/app/academy/me');
  await expect(other.getByText('Studio sessions')).toBeVisible();
  await expect(other.getByText('End a session in the')).toHaveCount(0);
});
test('the new pages fit a phone in the light theme', async ({ browser }) => {
  const p = await as(browser, fan, '/app', { width: 375, height: 812 });
  await p.getByRole('button', { name: 'Use light theme' }).click();
  for (const path of [
    '/app/music',
    '/app/music/analytics',
    '/app/music/privacy',
    '/app/pay',
    '/app/academy',
    '/app/academy/me',
    '/app/academy/artist',
    '/app/academy/sounds',
    '/app/academy/c/songwriting',
    '/app/dj',
    '/app/people',
  ]) {
    await p.goto(path);
    await expect(p.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(p.getByText('Loading', { exact: true })).toHaveCount(0);
    await sound(p);
    await shot(p, `phone/${path.slice(5).replaceAll('/', '-')}`);
  }
  await p.goto('/app/dj');
  await p.getByRole('button', { name: 'Open the studio' }).click();
  await p.getByRole('button', { name: 'Load deck A' }).click();
  await p.getByRole('dialog').getByRole('button', { name: 'Load' }).first().click();
  await expect(p.getByTestId('bpm-A')).toBeVisible({ timeout: 40_000 });
  await sound(p);
  await shot(p, 'dj/dj-studio-phone');
});
