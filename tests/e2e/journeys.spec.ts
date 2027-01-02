import { expect, test, type Browser, type Page } from '@playwright/test';
import { API, call, createUser, day, grant, ok, PASSWORD, reset, signIn, type TestUser } from '../helpers';

/** Journeys through the real interface against the real API on emulators. They build on each other, in order. */
test.describe.configure({ mode: 'serial' });
let admin: TestUser,
  editor: TestUser,
  fanB: TestUser,
  verifyUrl = '';
const AUTH = 'http://127.0.0.1:9099';
const errors: string[] = [];
async function as(browser: Browser, email: string, path = '/app', size?: { width: number; height: number }) {
  const ctx = await browser.newContext({
    baseURL: 'http://localhost:5273',
    colorScheme: 'dark',
    viewport: size ?? { width: 1360, height: 850 },
    acceptDownloads: true,
  });
  const page = await ctx.newPage();
  watch(page);
  await page.goto(`/login?next=${encodeURIComponent(path)}`);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${path.replace(/[?]/g, '\\?')}`));
  return page;
}
const watch = (p: Page) => p.on('pageerror', (e) => errors.push(`${p.url()}: ${e.message}`));
async function user(email: string, handle: string): Promise<TestUser> {
  return { ...(await signIn(email)), email, handle };
}

test.beforeAll(async () => {
  test.setTimeout(240_000);
  await reset();
  admin = await createUser('e2e_admin', { displayName: 'Ada Admin' });
  await grant(admin, 'super_admin');
  editor = await createUser('e2e_editor', { displayName: 'Edie Editor' });
  await grant(editor, 'content_editor');
  fanB = await createUser('e2e_bo', { displayName: 'Bo Synthetic' });
  await ok(admin, 'POST', '/staff/automations/install');
});
test.afterAll(() => {
  expect(errors).toEqual([]);
});

test('a fan registers, confirms their email and saves a concert', async ({ page }) => {
  watch(page);
  await page.goto('/');
  await page.getByRole('link', { name: 'Start your wallet' }).click();
  await page.getByLabel('Email', { exact: true }).fill('e2e_fan@example.test');
  await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.getByLabel('Name', { exact: true }).fill('Fay Synthetic');
  await page.getByLabel('Handle', { exact: true }).fill('e2e_fay');
  await page.getByLabel('I am 18 or older', { exact: true }).check();
  await page.getByLabel(/I accept the/).check();
  await page.getByRole('button', { name: 'Open my wallet' }).click();
  await expect(page.getByRole('heading', { name: 'Hello, Fay' })).toBeVisible();
  await expect(page.getByText('Confirm your email to message')).toBeVisible();
  const codes = (await (await fetch(`${AUTH}/emulator/v1/projects/demo-same-set/oobCodes`)).json()) as {
    oobCodes: { email: string; requestType: string; oobLink: string }[];
  };
  await fetch(
    codes.oobCodes.filter((c) => c.email === 'e2e_fan@example.test' && c.requestType === 'VERIFY_EMAIL').at(-1)!
      .oobLink,
  );
  await page.getByRole('button', { name: 'I have confirmed it' }).click();
  await expect(page.getByText('Confirm your email to message')).toHaveCount(0);
  await page.goto('/app/wallet/new');
  await page.getByLabel('Artist', { exact: true }).fill('The Placeholder Quartet');
  await page.getByLabel('Concert name', { exact: true }).fill('Basement Tapes');
  await page.getByLabel('Date', { exact: true }).fill('2024-03-08');
  await page.getByLabel('Favourite moment', { exact: true }).fill('The lights failed and nobody stopped singing.');
  await page.getByRole('button', { name: 'Save card' }).click();
  await expect(page.getByRole('heading', { name: 'Basement Tapes' })).toBeVisible();
  await expect(page.getByText('The lights failed and nobody stopped singing.')).toBeVisible();
  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download' }).click(),
  ]);
  expect(dl.suggestedFilename()).toMatch(/\.(png|jpg)$/);
  await page.goto('/app/wallet');
  await page.getByLabel('Search your wallet', { exact: true }).fill('zzz');
  await expect(page.getByText('No cards match')).toBeVisible();
  await page.getByLabel('Search your wallet', { exact: true }).fill('placeholder');
  await page.getByRole('button', { name: 'Timeline', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'The Placeholder Quartet' })).toBeVisible();
});

test('an artist applies and a person verifies them', async ({ browser }) => {
  await createUser('e2e_star', { displayName: 'Sol Synthetic' });
  const a = await as(browser, 'e2e_star@example.test', '/studio/apply');
  await a.getByLabel('Artist or band name', { exact: true }).fill('Sol Synthetic Band');
  await a.getByLabel('Biography', { exact: true }).fill('A synthetic act that exists only in tests.');
  await a.getByRole('button', { name: 'Soul', exact: true }).click();
  await a.getByLabel('Official links', { exact: true }).fill('https://example.com/sol');
  await a.getByLabel('Official links', { exact: true }).press('Enter');
  await a.getByLabel('How can we confirm it is you?', { exact: true }).fill('Synthetic evidence for an isolated test.');
  await a.getByLabel('Contact email', { exact: true }).fill('e2e_star@example.test');
  await a.getByRole('button', { name: 'Send application' }).click();
  await expect(a.getByText('We are reviewing Sol Synthetic Band')).toBeVisible();
  const s = await as(browser, admin.email, '/admin/verification');
  await s.getByRole('button', { name: 'Approve', exact: true }).click();
  await s
    .getByLabel('How did you confirm this is the artist?', { exact: true })
    .fill('Two independent synthetic signals');
  await s.getByRole('button', { name: 'Verify artist' }).click();
  await expect(s.getByText('No applications waiting')).toBeVisible();
  await a.goto('/studio');
  await expect(a.getByRole('heading', { name: 'Artist studio' })).toBeVisible();
  // A signed-in person opening a public page directly: the session restores while the page loads.
  await a.goto('/artists');
  await expect(a.getByText('Sol Synthetic Band')).toBeVisible();
});

test('an artist creates a concert and signs for a fan at a table', async ({ browser }) => {
  const star = await user('e2e_star@example.test', 'e2e_star');
  const a = await as(browser, star.email, '/studio');
  await a.waitForURL(/\/studio\/[\w-]+/);
  const aid = a.url().split('/studio/')[1]!.split('/')[0]!;
  await a.getByRole('link', { name: 'Events', exact: true }).click();
  await a.getByRole('button', { name: 'Add event' }).click();
  const d = a.getByRole('dialog');
  await d.getByLabel('Event name', { exact: true }).fill('Opening Night');
  await d.getByLabel('Venue', { exact: true }).fill('Test Hall');
  await d.getByLabel('City', { exact: true }).fill('Testville');
  await d.getByLabel('Country', { exact: true }).fill('Testland');
  await d.getByLabel('Date', { exact: true }).fill(day(0));
  await d.getByRole('button', { name: 'Publish event' }).click();
  await expect(a.getByRole('link', { name: 'Opening Night' })).toBeVisible();
  await a.getByRole('link', { name: 'Signing', exact: true }).click();
  await a.getByRole('button', { name: 'New edition' }).click();
  await d.getByLabel('Name', { exact: true }).fill('First fifty');
  await d.getByLabel('How many', { exact: true }).fill('50');
  await d.getByRole('button', { name: 'Create edition' }).click();
  await a.getByRole('button', { name: 'Open a table' }).click();
  await d.getByRole('button', { name: 'Open table' }).click();
  await expect(a.getByRole('img', { name: /QR code for fans/ })).toBeVisible();
  const sid = a.url().split('/signing/')[1]!;
  const { qr } = await ok(star, 'GET', `/studio/${aid}/sessions/${sid}`);
  const f = await as(browser, 'e2e_fan@example.test', `/sign/${sid}`);
  await f.goto(`/sign/${sid}?t=${qr.token}`);
  await f.getByRole('button', { name: 'Get my code' }).click();
  await expect(f.getByRole('heading', { name: 'You are in line' })).toBeVisible();
  const code = (await f.getByLabel(/^Your code is/).textContent())!;
  await a.getByRole('button', { name: 'Sign', exact: true }).click();
  await d.getByLabel("Code on the fan's screen", { exact: true }).fill('0000');
  const pad = d.getByLabel('Signature area', { exact: true });
  const b = (await pad.boundingBox())!;
  await a.mouse.move(b.x + 40, b.y + b.height * 0.6);
  await a.mouse.down();
  for (let i = 0; i < 40; i++)
    await a.mouse.move(b.x + 40 + (i * (b.width - 90)) / 40, b.y + b.height * (0.5 + 0.28 * Math.sin(i / 3)));
  await a.mouse.up();
  await d.getByRole('button', { name: 'Issue autograph' }).click();
  await expect(a.getByRole('alert').or(a.getByRole('status')).filter({ hasText: /code/i }).first()).toBeVisible();
  await d.getByLabel("Code on the fan's screen", { exact: true }).fill(code);
  await d.getByRole('button', { name: 'Issue autograph' }).click();
  await expect(f.getByRole('heading', { name: 'Signed for you' })).toBeVisible();
  await f.getByRole('link', { name: 'See it in your wallet' }).click();
  await f
    .getByRole('link', { name: /Opening Night|Sol Synthetic Band/ })
    .first()
    .click();
  await expect(f.getByText('Artist-authenticated')).toBeVisible();
  verifyUrl = (await f.getByRole('link', { name: 'Open verification record' }).getAttribute('href'))!;
});

test('anyone can verify, and a revocation stays visible', async ({ browser, page }) => {
  watch(page);
  await page.goto('/verify');
  await page.getByLabel('Autograph ID or link', { exact: true }).fill(`http://localhost:5273${verifyUrl}`);
  await page.getByRole('button', { name: 'Check it' }).click();
  await expect(page.getByRole('heading', { name: 'This autograph is genuine' })).toBeVisible();
  await expect(page.getByText('First fifty, number 1 of 50')).toBeVisible();
  await expect(page.getByText('Fay Synthetic')).toHaveCount(0);
  const a = await as(browser, 'e2e_star@example.test', '/studio');
  await a.waitForURL(/\/studio\/[\w-]+/);
  await a.getByRole('link', { name: 'Issued', exact: true }).click();
  await a.getByRole('button', { name: 'Revoke', exact: true }).click();
  const d = a.getByRole('dialog');
  await d.getByLabel(/Reason/).fill('Issued during a test run');
  await d.getByRole('button', { name: 'Revoke', exact: true }).click();
  await expect(a.getByRole('cell', { name: 'Revoked' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'This autograph was revoked' })).toBeVisible();
  await expect(page.getByText('Issued during a test run')).toBeVisible();
});

test('two fans match, connect and talk live', async ({ browser }) => {
  const a = await as(browser, 'e2e_fan@example.test', '/app/profile'),
    b = await as(browser, fanB.email, '/app/profile');
  for (const p of [a, b]) {
    await p.getByLabel('Favourite artists', { exact: true }).fill('Sol Synthetic Band');
    await p.getByLabel('Favourite artists', { exact: true }).press('Enter');
    await p.getByRole('button', { name: 'Soul', exact: true }).click();
    await p.getByRole('button', { name: 'Save profile' }).click();
    await expect(p.getByText('Profile saved.')).toBeVisible();
    await p.goto('/app/settings');
    await p.getByLabel('Show me to people who share my music', { exact: true }).check();
    await p.getByRole('button', { name: 'Save settings' }).click();
    await expect(p.getByText('Settings saved.')).toBeVisible();
  }
  await a.goto('/app/people');
  await expect(a.getByText('You both love Sol Synthetic Band')).toBeVisible();
  await a.getByRole('button', { name: 'Connect', exact: true }).click();
  await b.goto('/app/people');
  await b.getByRole('button', { name: /Requests/ }).click();
  await b.getByRole('button', { name: 'Accept', exact: true }).click();
  await b.getByRole('button', { name: 'Connections', exact: true }).click();
  await b.getByRole('link', { name: 'Message', exact: true }).click();
  await b.getByLabel('Message', { exact: true }).fill('Did you hear the encore?');
  await b.getByRole('button', { name: 'Send', exact: true }).click();
  await a.goto('/app/messages');
  await a.getByRole('link', { name: /Bo Synthetic/ }).click();
  await expect(a.getByRole('log').getByText('Did you hear the encore?')).toBeVisible();
  await a.getByLabel('Message', { exact: true }).fill('Eleven minutes of it.');
  await a.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(b.getByRole('log').getByText('Eleven minutes of it.')).toBeVisible();
  await a.goto('/app/community');
  await a.getByLabel('Share with your connections', { exact: true }).fill('Best night of the year.');
  await a.getByRole('button', { name: 'Post', exact: true }).click();
  await b.goto('/app/community');
  await expect(b.getByText('Best night of the year.')).toBeVisible();
});

test('an editor drafts, an approver publishes, the public reads', async ({ browser, page }) => {
  watch(page);
  const e = await as(browser, editor.email, '/admin/r/content');
  await e.getByRole('button', { name: 'New entry' }).click();
  let d = e.getByRole('dialog');
  await d.getByLabel('Title', { exact: true }).fill('A test story');
  await d.getByLabel('Slug', { exact: true }).fill('a-test-story');
  await d.getByLabel('Body', { exact: true }).fill('## Heading\n\nA synthetic paragraph.');
  await expect(d.getByRole('option', { name: /Published \(needs an approver\)/ })).toBeDisabled();
  await d.getByRole('combobox', { name: 'Status' }).selectOption('in_review');
  await d.getByRole('button', { name: 'Save entry' }).click();
  await expect(e.getByRole('button', { name: 'A test story' })).toBeVisible();
  expect((await call(editor, 'GET', '/staff/users')).status).toBe(403);
  await page.goto('/stories');
  await expect(page.getByText('A test story')).toHaveCount(0);
  const s = await as(browser, admin.email, '/admin/r/content');
  await s.getByRole('button', { name: 'A test story' }).click();
  d = s.getByRole('dialog');
  await d.getByRole('combobox', { name: 'Status' }).selectOption('published');
  await d.getByRole('button', { name: 'Save entry' }).click();
  await expect(d).toHaveCount(0);
  await page.goto('/stories');
  await page.getByRole('link', { name: /A test story/ }).click();
  await expect(page.getByText('A synthetic paragraph.')).toBeVisible();
});

test('marketing plans a campaign and exports the calendar', async ({ browser }) => {
  const s = await as(browser, admin.email, '/admin/r/campaigns');
  await s.getByRole('button', { name: 'New campaign' }).click();
  const d = s.getByRole('dialog');
  await d.getByLabel('Name', { exact: true }).fill('Founding artists');
  await d.getByLabel('Objective', { exact: true }).fill('Invite the first artists.');
  await d.getByRole('button', { name: 'Save campaign' }).click();
  await expect(s.getByRole('button', { name: 'Founding artists' })).toBeVisible();
  await s.goto('/admin/r/calendar');
  await s.getByRole('button', { name: 'Load the 26-week plan' }).click();
  await expect(s.getByRole('table')).toBeVisible({ timeout: 60_000 });
  const [dl] = await Promise.all([s.waitForEvent('download'), s.getByRole('button', { name: 'Export CSV' }).click()]);
  expect(dl.suggestedFilename()).toBe('calendar.csv');
});

test('access is refused to people without it', async ({ browser, page }) => {
  watch(page);
  await page.goto('/admin/people');
  await expect(page).toHaveURL(/\/login/);
  const b = await as(browser, fanB.email, '/admin');
  await expect(b.getByText('This area is for the Same Set team')).toBeVisible();
  expect((await call(fanB, 'GET', '/staff/r/crm')).status).toBe(403);
  expect((await fetch(`${API}/me`)).status).toBe(401);
});

test('pages fit a phone, and the light theme works', async ({ browser }) => {
  const p = await as(browser, 'e2e_fan@example.test', '/app', { width: 375, height: 812 });
  for (const path of [
    '/app',
    '/app/wallet',
    '/app/people',
    '/app/messages',
    '/app/community',
    '/app/settings',
    '/app/profile',
    '/events',
    '/help/concert-wallet',
    '/',
    '/artists',
  ]) {
    await p.goto(path);
    await expect(p.getByRole('heading').first()).toBeVisible();
    await expect(p.getByText('Loading', { exact: true })).toHaveCount(0);
    expect(
      await p.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      `${path} scrolls sideways`,
    ).toBeLessThanOrEqual(0);
  }
  await p.getByRole('button', { name: 'Menu' }).click();
  await expect(p.getByRole('link', { name: 'Open wallet' })).toBeVisible();
  await p.getByRole('button', { name: 'Use light theme' }).click();
  expect(await p.evaluate(() => document.documentElement.dataset.theme)).toBe('light');
});
