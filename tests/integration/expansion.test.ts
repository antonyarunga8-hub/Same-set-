import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { COURSES } from '@same-set/core/courses';
import { renderTrack, wav, PRACTICE_TRACKS } from '@same-set/core';
import {
  API,
  call,
  createUser,
  day,
  grant,
  makeArtist,
  ok,
  patchDoc,
  readAll,
  readDoc,
  reset,
  signIn,
  type TestUser,
} from '../helpers';
import { KEY, paystackSign, startProviders, stopProviders, stub } from '../providers';

let root: TestUser,
  fan: TestUser,
  pal: TestUser,
  star: TestUser,
  money: TestUser,
  editor: TestUser,
  checker: TestUser,
  teacher: TestUser,
  aid: string;
beforeAll(async () => {
  await reset();
  await startProviders();
  [root, fan, pal, star, money, editor, checker, teacher] = (await Promise.all(
    ['x_root', 'x_fan', 'x_pal', 'x_star', 'x_money', 'x_editor', 'x_checker', 'x_teacher'].map((h) => createUser(h)),
  )) as [TestUser, TestUser, TestUser, TestUser, TestUser, TestUser, TestUser, TestUser];
  await grant(root, 'super_admin');
  await grant(money, 'finance_manager');
  await grant(editor, 'academy_editor');
  await grant(checker, 'academy_reviewer');
  await grant(teacher, 'instructor');
  aid = await makeArtist(star, root, 'Fixture Act', 'fixture-act');
});
afterAll(stopProviders);
const hook = async (path: string, raw: string, headers: Record<string, string> = {}) =>
  (
    await fetch(`${API}/public/hooks/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: raw,
    })
  ).status;
const rid = () => crypto.randomUUID();
const prefs = (x: object = {}) => ({
  match: { service: false, history: false, communities: false },
  audience: 'everyone',
  hiddenArtists: [],
  profile: { hours: 'private', artists: 'private', genres: 'private', discoveries: 'private' },
  ...x,
});
const upload = async (u: TestUser, b: Uint8Array, q = 'purpose=submission&rights=own_work', type = 'audio/wav') => {
  const r = await fetch(`${API}/files?${q}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${u.token}`, 'Content-Type': type },
    body: b as BodyInit,
  });
  return { status: r.status, body: (await r.json()) as any };
};

describe('connected music', () => {
  const connect = async (u: TestUser) => {
    const { url } = await ok(u, 'POST', '/music/spotify/start');
    const q = new URL(url).searchParams;
    expect(q.get('code_challenge_method')).toBe('S256');
    return q.get('state')!;
  };
  it('binds a sign-in to the person who began it, once', async () => {
    const state = await connect(fan);
    expect((await call(pal, 'POST', '/music/spotify/finish', { code: 'good-code', state })).status).toBe(400);
    const again = await connect(fan);
    await ok(fan, 'POST', '/music/spotify/finish', { code: 'good-code', state: again });
    expect((await call(fan, 'POST', '/music/spotify/finish', { code: 'good-code', state: again })).status).toBe(400);
    const d = await readDoc(`musicConnections/${fan.uid}_spotify`);
    expect(d.account).toBe('Fixture Listener');
    expect(JSON.stringify(d)).not.toContain('sp-refresh');
  });
  it('reports each step as the service answered it, including a partial sync', async () => {
    expect(await ok(fan, 'POST', '/music/spotify/sync/topArtists')).toEqual({ ok: true, count: 2 });
    stub.down.add('recently-played');
    expect((await ok(fan, 'POST', '/music/spotify/sync/recent')).ok).toBe(false);
    stub.down.clear();
    const s = (await ok(fan, 'GET', '/music')).providers.find((p: any) => p.id === 'spotify');
    expect(s.connection.stages.topArtists.ok).toBe(true);
    expect(s.connection.stages.recent.ok).toBe(false);
    expect((await ok(fan, 'POST', '/music/spotify/sync/recent')).ok).toBe(true);
  });
  it('renews an ended access token, and says so when access was withdrawn', async () => {
    await patchDoc('_emulator/config', { X: 'x' });
    const state = await connect(pal);
    await ok(pal, 'POST', '/music/spotify/finish', { code: 'good-code', state });
    stub.ended = true;
    const r = await ok(pal, 'POST', '/music/spotify/sync/topTracks');
    stub.ended = false;
    expect(r).toMatchObject({ ok: false, expired: true });
    expect((await readDoc(`musicConnections/${pal.uid}_spotify`)).status).toBe('expired');
  });
  it('connects Apple Music, reads every page, and refuses a bad user token', async () => {
    const { developerToken } = await ok(fan, 'POST', '/music/apple/start');
    expect(JSON.parse(Buffer.from(developerToken.split('.')[0], 'base64url').toString()).alg).toBe('ES256');
    expect((await call(fan, 'POST', '/music/apple/finish', { userToken: 'bad-user-token' })).status).toBe(400);
    for (const u of [fan, pal]) {
      await ok(u, 'POST', '/music/apple/finish', { userToken: 'fixture-user-token' });
      for (const s of ['recent', 'heavy', 'artists', 'songs', 'playlists'])
        await ok(u, 'POST', `/music/apple/sync/${s}`);
    }
    const a = (await ok(fan, 'GET', '/music')).providers.find((p: any) => p.id === 'apple');
    expect(a.items.songs.count).toBe(120);
  });
  it('counts imported plays exactly, and never twice', async () => {
    const plays = Array.from({ length: 60 }, (_, i) => ({
      t: new Date(Date.UTC(2026, 10, 1 + (i % 30), 8, i)).toISOString(),
      ms: 180000,
      a: i % 2 ? 'Ayub Ogada' : 'Eric Wainaina',
      n: 'Fixture song',
    }));
    expect(await ok(fan, 'POST', '/music/import', { source: 'spotify_file', plays })).toEqual({
      added: 60,
      repeated: 0,
    });
    expect(await ok(fan, 'POST', '/music/import', { source: 'spotify_file', plays })).toEqual({
      added: 0,
      repeated: 60,
    });
    const a = await ok(fan, 'GET', '/music/analytics?from=2026-11-01&to=2026-11-30&by=week');
    expect(a.hours).toBeCloseTo(3, 1);
    expect(a.artists[0].plays).toBe(30);
    await ok(fan, 'POST', '/music/import', {
      source: 'shazam_file',
      plays: [{ t: '2026-11-02T10:00:00.000Z', ms: null, a: 'Nyashinski', n: 'Fixture tag' }],
    });
    expect((await ok(fan, 'GET', '/music/analytics?from=2026-11-01&to=2026-11-30')).plays).toBe(60);
  });
  it('matches on shared artists only after both agree, and never on Spotify account data', async () => {
    for (const u of [fan, pal])
      await ok(u, 'PUT', '/me/settings', {
        profileVisibility: 'public',
        discoverable: true,
        matchOnHumour: true,
        matchOnPersonality: true,
        matchOnConcerts: true,
        messagesFrom: 'connections',
        notify: { autographs: true, social: true, events: true },
        consent: { marketing: false, analytics: false, ai: false },
      });
    expect((await ok(fan, 'GET', '/matches')).matches).toEqual([]);
    for (const u of [fan, pal])
      await ok(u, 'PUT', '/music/prefs', prefs({ match: { service: true, history: true, communities: false } }));
    const m = (await ok(fan, 'GET', '/matches')).matches;
    expect(m).toHaveLength(1);
    const l = m[0].dimensions.find((d: any) => d.key === 'listening');
    expect(l.shared).toContain('Ayub Ogada');
    expect(JSON.stringify(m)).not.toContain('Fixture Secret Act');
    expect(JSON.stringify(await readDoc(`matchIndex/${fan.uid}`))).not.toContain('Fixture Secret Act');
  });
  it('respects hidden artists, audience and profile choices', async () => {
    await ok(
      pal,
      'PUT',
      '/music/prefs',
      prefs({ match: { service: true, history: true, communities: false }, hiddenArtists: ['Ayub Ogada'] }),
    );
    expect(JSON.stringify((await ok(fan, 'GET', '/matches')).matches)).not.toContain('Ayub Ogada');
    await ok(
      pal,
      'PUT',
      '/music/prefs',
      prefs({ match: { service: true, history: true, communities: false }, audience: 'communities' }),
    );
    expect((await ok(fan, 'GET', '/matches')).matches).toEqual([]);
    expect(await ok(pal, 'GET', `/people/${fan.handle}/music`)).toBeNull();
    await ok(
      fan,
      'PUT',
      '/music/prefs',
      prefs({ profile: { hours: 'private', artists: 'public', genres: 'private', discoveries: 'private' } }),
    );
    const shown = await ok(pal, 'GET', `/people/${fan.handle}/music`);
    expect(shown.artists).toContain('Ayub Ogada');
    expect(shown).not.toHaveProperty('hours');
  });
  it('deletes everything a service gave when it is disconnected', async () => {
    await ok(fan, 'DELETE', '/music/spotify');
    expect((await readAll('musicData', 'uid', fan.uid)).filter((d) => d.provider === 'spotify')).toEqual([]);
    expect(await readDoc(`musicConnections/${fan.uid}_spotify`)).toBeNull();
    expect((await call(fan, 'POST', '/music/spotify/sync/recent')).status).toBe(404);
  });
  it('keeps staff health pages free of what people listen to', async () => {
    expect((await call(fan, 'GET', '/staff/music')).status).toBe(403);
    expect(JSON.stringify(await ok(root, 'GET', '/staff/music'))).not.toContain('Ayub Ogada');
  });
});

describe('payments', () => {
  let plan: string, pass: string, usd: string, kes: string;
  const offer = async (x: object) =>
    (
      await ok(root, 'POST', '/staff/r/offers', {
        title: 'Fixture plan',
        kind: 'membership',
        status: 'available',
        currency: 'KES',
        price: 250,
        interval: 'month',
        byPaystack: true,
        ...x,
      })
    ).id as string;
  const buy = (u: TestUser, offerId: string, x: object = {}) =>
    call(u, 'POST', '/pay/checkout', { offerId, provider: 'paystack', requestId: rid(), ...x });
  const see = async (u: TestUser, id: string) => {
    await patchDoc(`payments/${id}`, { checkedAt: '2000-01-01T00:00:00.000Z' });
    return ok(u, 'GET', `/pay/payments/${id}`);
  };
  it('lets only finance staff set prices', async () => {
    expect((await call(editor, 'POST', '/staff/r/offers', { title: 'x', kind: 'membership' })).status).toBe(403);
    expect((await call(fan, 'GET', '/staff/finance')).status).toBe(403);
    expect((await call(editor, 'GET', '/staff/finance')).status).toBe(403);
    plan = await offer({});
    kes = await offer({
      title: 'Fixture course',
      kind: 'course',
      unlocks: 'fixture-course',
      interval: 'once',
      byMpesa: true,
      price: 100,
    });
    usd = await offer({
      title: 'Fixture pack',
      kind: 'asset_pack',
      unlocks: 'fixture-pack',
      interval: 'once',
      currency: 'USD',
      price: 4.99,
      byPaypal: true,
      byPaystack: false,
      artistId: aid,
      artistPercent: 80,
    });
    const ev = await ok(star, 'POST', `/studio/${aid}/events`, {
      title: 'Fixture Night',
      venueName: 'Hall',
      city: 'Testville',
      country: 'Testland',
      date: day(3),
    });
    pass = await offer({
      title: 'Fixture entry',
      kind: 'event_entry',
      unlocks: ev.id,
      interval: 'once',
      stock: 1,
      price: 500,
    });
  });
  it('never believes the browser or an unsigned message', async () => {
    stub.card = 'abandoned';
    const request = rid();
    const a = await buy(fan, plan, { autoRenew: true, requestId: request });
    expect(a.body, JSON.stringify(a.body)).toHaveProperty('id');
    const b = await buy(fan, plan, { autoRenew: true, requestId: request });
    expect(b.body.id).toBe(a.body.id);
    expect((await see(fan, a.body.id)).state).toBe('pending');
    const raw = JSON.stringify({ event: 'charge.success', data: { reference: a.body.id, amount: 25000 } });
    expect(await hook('paystack', raw)).toBe(401);
    expect(await hook('paystack', raw, { 'x-paystack-signature': paystackSign(raw + ' ') })).toBe(401);
    // Even a signed message only makes us ask. Paystack still says it is not paid.
    expect(await hook('paystack', raw, { 'x-paystack-signature': paystackSign(raw) })).toBe(200);
    expect((await readDoc(`payments/${a.body.id}`)).state).toBe('pending');
    expect((await call(pal, 'GET', `/pay/payments/${a.body.id}`)).status).toBe(404);
    stub.card = 'success';
    expect(await hook('paystack', raw, { 'x-paystack-signature': paystackSign(raw) })).toBe(200);
    expect(await hook('paystack', raw, { 'x-paystack-signature': paystackSign(raw) })).toBe(200);
    expect((await readDoc(`payments/${a.body.id}`)).state).toBe('succeeded');
    const m = await readDoc(`memberships/${fan.uid}_membership`);
    expect(m.status).toBe('active');
    expect(Date.parse(m.endsAt) - Date.now()).toBeLessThan(32 * 864e5);
    expect(JSON.stringify(m)).not.toContain('AUTH_fixture');
    expect(JSON.stringify(await ok(fan, 'GET', '/pay'))).not.toContain(KEY);
  });
  it('holds a payment whose amount is wrong', async () => {
    stub.says = 100;
    const a = await buy(pal, plan);
    expect((await see(pal, a.body.id)).state).toBe('pending');
    stub.says = null;
    expect((await readAll('financeAlerts', 'paymentId', a.body.id))[0].kind).toBe('amount_mismatch');
  });
  it('takes M-Pesa on the phone and reads the callback safely', async () => {
    stub.mpesa = 'wait';
    expect((await buy(fan, kes, { provider: 'mpesa', phone: '12' })).status).toBe(400);
    const a = await buy(fan, kes, { provider: 'mpesa', phone: '0712 345 678' });
    expect(a.body, JSON.stringify(a.body)).toHaveProperty('id');
    const sent = stub.seen.findLast((s) => s.path.includes('processrequest'))!.body;
    expect(sent).toMatchObject({
      Amount: '100',
      PhoneNumber: '254712345678',
      TransactionType: 'CustomerPayBillOnline',
    });
    expect((await see(fan, a.body.id)).state).toBe('pending');
    const path = new URL(sent.CallBackURL).pathname.split('/hooks/')[1]!;
    const p = await readDoc(`payments/${a.body.id}`);
    const msg = JSON.stringify({
      Body: {
        stkCallback: {
          CheckoutRequestID: p.providerRef,
          ResultCode: 0,
          CallbackMetadata: { Item: [{ Name: 'MpesaReceiptNumber', Value: 'FIXTURE123' }] },
        },
      },
    });
    expect(
      await hook(
        path.replace(/.$/, (x) => (x === 'A' ? 'B' : 'A')),
        msg,
      ),
    ).toBe(401);
    expect(await hook(path, msg)).toBe(200);
    expect((await readDoc(`payments/${a.body.id}`)).state).toBe('pending');
    stub.mpesa = 'paid';
    expect(await hook(path, msg)).toBe(200);
    expect(await see(fan, a.body.id)).toMatchObject({ state: 'succeeded', receipt: 'FIXTURE123' });
    stub.mpesa = 'cancelled';
    const b = await buy(pal, kes, { provider: 'mpesa', phone: '254712345678' });
    expect(await see(pal, b.body.id)).toMatchObject({ state: 'failed', reason: 'You cancelled the request.' });
  });
  it('captures PayPal once and verifies its messages', async () => {
    expect((await buy(fan, kes, { provider: 'paypal' })).status).toBe(400);
    const a = await buy(fan, usd, { provider: 'paypal' });
    expect((await see(fan, a.body.id)).state).toBe('pending');
    stub.paypal = 'APPROVED';
    const raw = JSON.stringify({
      event_type: 'CHECKOUT.ORDER.APPROVED',
      resource: { purchase_units: [{ custom_id: a.body.id }] },
    });
    expect(await hook('paypal', raw, { 'paypal-transmission-id': 'x', 'paypal-transmission-sig': 'bad' })).toBe(401);
    expect(await hook('paypal', raw, { 'paypal-transmission-id': 'x', 'paypal-transmission-sig': 'good' })).toBe(200);
    expect((await see(fan, a.body.id)).state).toBe('succeeded');
    expect(stub.captures).toBe(1);
    expect((await readAll('earnings', 'paymentId', a.body.id))[0].amount).toBe(399);
    expect((await buy(fan, usd, { provider: 'paypal' })).body.code).toBe('owned');
  });
  it('sells only what is left, and lets a pass in once', async () => {
    const a = await buy(fan, pass);
    await see(fan, a.body.id);
    expect((await buy(pal, pass)).body.code).toBe('sold_out');
    const k = (await ok(fan, 'GET', '/pay')).bought.find((b: any) => b.pass).pass;
    expect((await call(pal, 'POST', `/pay/passes/${k}/use`)).status).toBe(403);
    await ok(star, 'POST', `/pay/passes/${k}/use`);
    expect((await call(star, 'POST', `/pay/passes/${k}/use`)).body.code).toBe('used');
  });
  it('renews a card, retries a decline, and stops when told', async () => {
    const id = `memberships/${fan.uid}_membership`;
    const due = () => patchDoc(id, { renewAt: '2020-01-01T00:00:00.000Z' });
    const before = (await readDoc(id)).endsAt;
    await due();
    await ok(money, 'POST', '/staff/finance/tick');
    const after = await readDoc(id);
    expect(after.endsAt > before).toBe(true);
    await ok(money, 'POST', '/staff/finance/tick');
    expect((await readDoc(id)).endsAt).toBe(after.endsAt);
    stub.charge = 'failed';
    await due();
    await ok(money, 'POST', '/staff/finance/tick');
    expect(await readDoc(id)).toMatchObject({ status: 'past_due', tries: 1 });
    stub.charge = 'success';
    await ok(fan, 'POST', `/pay/memberships/${fan.uid}_membership/cancel`);
    expect(await readDoc(id)).toMatchObject({ autoRenew: false, status: 'cancelled' });
    expect((await call(pal, 'POST', `/pay/memberships/${fan.uid}_membership/resume`)).status).toBe(404);
  });
  it('refunds no more than was paid, and removes access after a full refund', async () => {
    const p = (await ok(fan, 'GET', '/pay')).payments;
    const m = p.find((x: any) => x.provider === 'mpesa'),
      pp = p.find((x: any) => x.provider === 'paypal');
    expect(
      (await call(editor, 'POST', `/staff/finance/payments/${pp.id}/refund`, { amount: 100, reason: 'Fixture refund' }))
        .status,
    ).toBe(403);
    expect(
      (await call(money, 'POST', `/staff/finance/payments/${pp.id}/refund`, { amount: 500, reason: 'Fixture refund' }))
        .body.code,
    ).toBe('too_much');
    const two = await Promise.all(
      [1, 2].map(() =>
        call(money, 'POST', `/staff/finance/payments/${pp.id}/refund`, { amount: 499, reason: 'Fixture refund' }),
      ),
    );
    expect(two.map((r) => r.status).sort()).toEqual([201, 409]);
    expect((await readDoc(`entitlements/${pp.id}`)).active).toBe(false);
    expect((await readDoc(`earnings/${pp.id}`)).status).toBe('reversed');
    const r = await ok(money, 'POST', `/staff/finance/payments/${m.id}/refund`, {
      amount: 10000,
      reason: 'Fixture refund',
    });
    expect(r.status).toBe('manual');
    expect((await readDoc(`entitlements/${m.id}`)).active).toBe(true);
    await ok(money, 'POST', `/staff/finance/refunds/${r.id}/sent`, { reference: 'FIXTUREREV' });
    expect((await readDoc(`entitlements/${m.id}`)).active).toBe(false);
  });
  it('pays artists through a recorded, two-person step', async () => {
    stub.paypal = 'APPROVED';
    const a = await buy(pal, usd, { provider: 'paypal' });
    await see(pal, a.body.id);
    expect((await call(star, 'POST', `/studio/${aid}/payouts`, { currency: 'USD' })).body.code).toBe('no_method');
    await ok(star, 'PUT', `/studio/${aid}/payout-method`, {
      kind: 'payoneer',
      name: 'Fixture Act',
      email: 'payee@example.test',
    });
    expect((await call(star, 'POST', `/studio/${aid}/payouts`, { currency: 'USD' })).body.code).toBe('nothing');
    await patchDoc(`earnings/${a.body.id}`, { availableAt: '2020-01-01T00:00:00.000Z' });
    await ok(money, 'POST', '/staff/finance/tick');
    const p = await ok(star, 'POST', `/studio/${aid}/payouts`, { currency: 'USD' });
    expect(p.amount).toBe(399);
    expect(JSON.stringify(await ok(money, 'GET', '/staff/finance/payouts'))).not.toContain('payee@');
    expect((await ok(money, 'POST', `/staff/finance/payouts/${p.id}/details`)).email).toBe('payee@example.test');
    await ok(money, 'POST', `/staff/finance/payouts/${p.id}/paid`, { reference: 'FIXTURE-REF' });
    expect(
      (await call(money, 'POST', `/staff/finance/payouts/${p.id}/paid`, { reference: 'FIXTURE-REF' })).status,
    ).toBe(409);
    expect((await ok(star, 'GET', `/studio/${aid}/earnings`)).totals.USD.paid).toBe(399);
    expect((await call(fan, 'GET', `/studio/${aid}/earnings`)).status).toBe(403);
  });
  it('reconciles without inventing differences', async () => {
    expect((await ok(money, 'POST', '/staff/finance/reconcile', { days: 1 })).checked).toBeGreaterThan(5);
  });
});

describe('academy', () => {
  const slug = 'dj-foundations';
  const C = COURSES.find((c) => c.slug === slug)!;
  const step = (u: TestUser, m: string, s = slug) =>
    call(u, 'POST', `/staff/academy/courses/${s}/${m}`, { note: 'Checked every source for this test.' });
  const solve = async (u: TestUser, id: string, right: boolean) => {
    const a = await readDoc(`attempts/${id}`);
    return ok(u, 'POST', `/academy/attempts/${id}`, {
      answers: a.asked.map((q: any) =>
        right ? Number(q.answer) : q.options?.length ? (Number(q.answer) + 1) % q.options.length : 999999,
      ),
    });
  };
  it('shows no course until someone else has verified it', async () => {
    expect((await ok(editor, 'POST', '/staff/academy/install')).added).toBe(COURSES.length);
    expect((await ok(editor, 'POST', '/staff/academy/install')).added).toBe(0);
    expect((await ok(fan, 'GET', '/academy')).courses).toEqual([]);
    expect(
      (await call(editor, 'POST', `/staff/academy/courses/${slug}/verify`, { note: 'Trying to verify' })).status,
    ).toBe(403);
    expect((await step(checker, 'publish')).status).toBe(409);
    // Editing sends it back to draft, and an editor who is also a reviewer still cannot approve their own words.
    await grant(editor, 'academy_editor', 'academy_reviewer');
    await ok(editor, 'PUT', `/staff/academy/courses/${slug}`, C);
    expect((await step(editor, 'submit')).status).toBe(200);
    expect((await step(editor, 'verify')).body.code).toBe('own_work');
    await ok(editor, 'PUT', `/staff/academy/courses/${slug}`, {
      ...C,
      sources: C.sources.map((s) => ({ ...s, checkedOn: '2025-01-01' })),
    });
    await step(editor, 'submit');
    expect((await step(checker, 'verify')).body.code).toBe('stale');
    await ok(editor, 'PUT', `/staff/academy/courses/${slug}`, {
      ...C,
      sources: C.sources.map((s) => ({ ...s, checkedOn: day(0) })),
    });
    await step(editor, 'submit');
    expect((await step(checker, 'verify')).status).toBe(200);
    expect((await step(checker, 'publish')).status).toBe(200);
    expect((await ok(fan, 'GET', '/academy')).courses.map((c: any) => c.slug)).toEqual([slug]);
  });
  it('saves progress across devices, and opening is not finishing', async () => {
    expect((await call(fan, 'POST', `/academy/courses/${slug}/quiz/quiz`)).body.code).toBe('not_enrolled');
    await ok(fan, 'POST', `/academy/courses/${slug}/enrol`, {});
    await ok(fan, 'POST', `/academy/courses/${slug}/lessons/tempo`, {});
    let e = (await ok(fan, 'GET', `/academy/courses/${slug}`)).enrolment;
    expect(e.last).toBe('tempo');
    expect(e.lessons.tempo.practisedAt).toBeUndefined();
    expect(e.completedAt).toBeNull();
    await ok(fan, 'POST', `/academy/courses/${slug}/lessons/tempo`, {
      minutes: 20,
      note: 'Matched two practice tracks by hand.',
    });
    e = (await ok({ ...fan }, 'GET', `/academy/courses/${slug}`)).enrolment;
    expect(e.lessons.tempo).toMatchObject({ minutes: 20 });
  });
  it('never sends answers before an attempt is handed in, then explains each miss', async () => {
    const q = await ok(fan, 'POST', `/academy/courses/${slug}/quiz/quiz`);
    expect(JSON.stringify(q)).not.toMatch(/"(answer|why|tolerance)"/);
    expect(JSON.stringify(await ok(fan, 'GET', `/academy/courses/${slug}`))).not.toContain('"questions"');
    expect(JSON.stringify((await ok(fan, 'GET', '/me/export')).attempts)).not.toContain('"answer"');
    expect((await ok(fan, 'POST', `/academy/courses/${slug}/quiz/quiz`)).id).toBe(q.id);
    expect((await call(pal, 'POST', `/academy/attempts/${q.id}`, { answers: [] })).status).toBe(404);
    const r = await solve(fan, q.id, false);
    expect(r).toMatchObject({ percent: 0, passed: false });
    expect(r.missed.length).toBeGreaterThan(0);
    expect(r.plan.length).toBeGreaterThan(0);
    expect(r.answers[0].why.length).toBeGreaterThan(5);
    expect((await call(fan, 'POST', `/academy/attempts/${q.id}`, { answers: [] })).status).toBe(409);
    expect((await call(fan, 'POST', `/academy/courses/${slug}/quiz/quiz`)).body.code).toBe('wait');
    await patchDoc(`attempts/${q.id}`, { submittedAt: '2026-01-01T00:00:00.000Z' });
    const again = await ok(fan, 'POST', `/academy/courses/${slug}/quiz/quiz`);
    const old = new Set(q.questions.map((x: any) => x.prompt));
    expect(again.questions.some((x: any) => old.has(x.prompt))).toBe(false);
    expect(again.questions.map((x: any) => x.objective)).toEqual(q.questions.map((x: any) => x.objective));
    const r2 = await solve(fan, again.id, true);
    expect(r2).toMatchObject({ percent: 100, passed: true });
    expect(r2.history.map((h: any) => h.percent)).toEqual([0, 100]);
  });
  it('checks uploads by content, keeps them private, and needs an instructor to pass them', async () => {
    expect((await upload(fan, new TextEncoder().encode('<script>'.repeat(20)))).status).toBe(415);
    const f = await upload(fan, new Uint8Array(wav(renderTrack(PRACTICE_TRACKS[0]!, 22050, { bars: 2 }), 22050)));
    expect(f.status).toBe(201);
    const get = (u: TestUser) => call(u, 'GET', `/files/${f.body.id}`);
    expect((await get(pal)).status).toBe(404);
    expect((await get(fan)).type).toContain('audio/wav');
    const s = await ok(fan, 'POST', `/academy/courses/${slug}/practical/work`, {
      text: 'The bass swap was clean. The start was late.',
      fileId: f.body.id,
      measured: { seconds: 2 },
    });
    expect(
      (await call(fan, 'POST', `/academy/courses/${slug}/practical/work`, { text: 'again', fileId: f.body.id })).body
        .code,
    ).toBe('waiting');
    expect((await call(pal, 'POST', `/staff/academy/submissions/${s.id}/review`, {})).status).toBe(403);
    expect((await get(teacher)).status).toBe(200);
    const k = C.checkpoints.find((x) => x.kind === 'practical')! as any;
    const marks = (met: boolean) => ({
      marks: k.criteria.map((c: any) => ({ id: c.id, met, note: 'Heard at 0:01 in the file.' })),
      summary: 'Fixture feedback for the learner.',
    });
    expect((await ok(teacher, 'POST', `/staff/academy/submissions/${s.id}/review`, marks(false))).passed).toBe(false);
    const p = await ok(fan, 'GET', `/academy/courses/${slug}/practical/work`);
    expect(p.brief).toBe(k.briefs[1]);
    expect(p.history[0].brief).toBe(k.briefs[0]);
    expect(p.plan.length).toBeGreaterThan(0);
    expect((await call(fan, 'POST', '/academy/certificates', { kind: 'course', slug })).body.code).toBe('not_finished');
    const s2 = await ok(fan, 'POST', `/academy/courses/${slug}/practical/work`, {
      text: 'Second try.',
      fileId: f.body.id,
    });
    expect((await ok(teacher, 'POST', `/staff/academy/submissions/${s2.id}/review`, marks(true))).passed).toBe(true);
    const item = await ok(fan, 'POST', '/academy/portfolio', {
      title: 'My blend',
      kind: 'mix',
      submissionId: s2.id,
      visibility: 'public',
    });
    expect((await get(pal)).status).toBe(200);
    await ok(fan, 'DELETE', `/academy/portfolio/${item.id}`);
    expect((await get(pal)).status).toBe(404);
  });
  it('issues a sealed certificate after a person approves it, and can revoke it', async () => {
    const c = await ok(fan, 'POST', '/academy/certificates', { kind: 'course', slug });
    const code = (await readDoc(`certificates/${c.id}`)).code;
    expect((await ok(null, 'GET', `/verify/certificate/${code}`)).result).toBe('unknown');
    expect(
      (await call(teacher, 'POST', `/staff/academy/certificates/${c.id}/issue`, { note: 'Looks complete' })).status,
    ).toBe(403);
    await ok(root, 'POST', `/staff/academy/certificates/${c.id}/issue`, { note: 'Every checkpoint checked' });
    expect(await ok(null, 'GET', `/verify/certificate/${code}`)).toMatchObject({ result: 'valid', subject: C.title });
    const was = await readDoc(`certificates/${c.id}`);
    await patchDoc(`certificates/${c.id}`, { payloadJson: was.payloadJson.replace(C.title, 'Something else') });
    expect((await ok(null, 'GET', `/verify/certificate/${code}`)).result).toBe('invalid');
    await patchDoc(`certificates/${c.id}`, { payloadJson: was.payloadJson });
    await ok(root, 'POST', `/staff/academy/certificates/${c.id}/revoke`, { note: 'Fixture revocation' });
    expect((await ok(null, 'GET', `/verify/certificate/${code}`)).result).toBe('revoked');
  });
  it('locks paid courses on the server and says plainly when the tutor is not set up', async () => {
    const s = 'songwriting';
    await ok(editor, 'PUT', `/staff/academy/courses/${s}`, { ...COURSES.find((c) => c.slug === s)!, access: 'paid' });
    for (const [u, m] of [
      [editor, 'submit'],
      [checker, 'verify'],
      [checker, 'publish'],
    ] as const)
      expect((await step(u, m, s)).status).toBe(200);
    const d = await ok(pal, 'GET', `/academy/courses/${s}`);
    expect(d.open).toBe(false);
    expect(d.lessons[0].body).toBeUndefined();
    expect((await call(pal, 'POST', `/academy/courses/${s}/enrol`, {})).status).toBe(402);
    expect((await call(fan, 'POST', '/academy/tutor', { slug, question: 'How do I match tempo?' })).body.code).toBe(
      'ai_unconfigured',
    );
  });
  it('controls who may use and download a sound', async () => {
    const sound = new Uint8Array(wav(renderTrack(PRACTICE_TRACKS[1]!, 22050, { bars: 2 }), 22050));
    expect((await upload(fan, new Uint8Array(200), 'purpose=sound&rights=own_work')).status).toBe(403);
    const f = await upload(editor, sound, 'purpose=sound&rights=own_work');
    const s = await ok(root, 'POST', '/staff/r/sounds', {
      title: 'Fixture loop',
      kind: 'loop',
      status: 'draft',
      licence: 'Made for this test.',
      rights: 'own_work',
      access: 'free',
      fileId: f.body.id,
      download: false,
    });
    expect((await call(fan, 'GET', `/files/${f.body.id}`)).status).toBe(404);
    await ok(root, 'PATCH', `/staff/r/sounds/${s.id}`, { status: 'published' });
    expect((await call(fan, 'GET', `/files/${f.body.id}`)).status).toBe(200);
    expect((await call(fan, 'GET', `/files/${f.body.id}?save=1`)).body.code).toBe('no_download');
  });
  it('counts real activity only', async () => {
    const a = await ok(root, 'GET', '/staff/academy/analytics');
    expect(a).toMatchObject({ learners: 1, certificates: 0, waiting: 0 });
    expect(a.courses.find((c: any) => c.slug === slug)).toMatchObject({
      enrolled: 1,
      completed: 1,
      firstPass: 0,
      retakePass: 100,
    });
  });
});

describe('leaving', () => {
  it('exports everything readable without secrets, then deletes it, keeping payment records', async () => {
    const x = await ok(fan, 'GET', '/me/export');
    expect(x.musicPlays[0].plays[0].a).toBeTruthy();
    expect(x.payments.length).toBeGreaterThan(0);
    expect(JSON.stringify([x.musicConnections, x.memberships])).not.toMatch(/"(token|card)":/);
    await ok({ ...fan, token: (await signIn(fan.email)).token }, 'DELETE', '/me');
    for (const c of [
      'musicPlays',
      'musicData',
      'musicConnections',
      'enrolments',
      'attempts',
      'submissions',
      'learners',
      'entitlements',
    ])
      expect(await readAll(c, 'uid', fan.uid), c).toEqual([]);
    expect((await readAll('payments', 'uid', fan.uid)).length).toBeGreaterThan(0);
  });
});
