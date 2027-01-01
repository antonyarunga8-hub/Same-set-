import { createHash, createPublicKey, verify } from 'node:crypto';
import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  call,
  createUser,
  day,
  grant,
  ink,
  joinAndSign,
  makeArtist,
  ok,
  patchDoc,
  readAll,
  readDoc,
  reset,
  signIn,
  station,
  until,
  type TestUser,
} from '../helpers';

let root: TestUser, fan: TestUser, fan2: TestUser, star: TestUser, rep: TestUser, aid: string;
const settings = (x: object = {}) => ({
  profileVisibility: 'connections',
  discoverable: true,
  matchOnHumour: true,
  matchOnPersonality: true,
  matchOnConcerts: true,
  messagesFrom: 'connections',
  notify: { autographs: true, social: true, events: true },
  consent: { marketing: false, analytics: false, ai: false },
  ...x,
});
const inbox = (u: TestUser): Promise<{ title: string }[]> => readAll('notifications', 'uid', u.uid);
beforeAll(async () => {
  await reset();
  [root, fan, fan2, star, rep] = (await Promise.all(
    ['t_root', 't_fan', 't_fan2', 't_star', 't_rep'].map((h) => createUser(h)),
  )) as [TestUser, TestUser, TestUser, TestUser, TestUser];
  await grant(root, 'super_admin');
  await ok(root, 'POST', '/staff/automations/install');
  aid = await makeArtist(star, root, 'Test Act', 'test-act');
});

describe('accounts', () => {
  it('rejects missing, broken and unregistered sessions', async () => {
    expect((await call(null, 'GET', '/me')).status).toBe(401);
    expect((await call({ ...fan, token: 'x.y.z' }, 'GET', '/me')).status).toBe(401);
    const u = await createUser('t_new', { register: false });
    expect((await call(u, 'GET', '/me')).body.code).toBe('no_profile');
  });
  it('requires adulthood and a free handle', async () => {
    const u = await createUser('t_young', { register: false });
    expect(
      (
        await call(u, 'POST', '/me/register', {
          handle: 't_young',
          displayName: 'x',
          isAdult: false,
          acceptTerms: true,
        })
      ).status,
    ).toBe(400);
    expect(
      (await call(u, 'POST', '/me/register', { handle: 't_fan', displayName: 'x', isAdult: true, acceptTerms: true }))
        .body.code,
    ).toBe('handle_taken');
  });
  it('starts private with no consent', async () => {
    const m = await ok(fan, 'GET', '/me');
    expect(m.settings.discoverable).toBe(false);
    expect(m.settings.consent).toEqual({ marketing: false, analytics: false, ai: false });
    expect((await call(null, 'GET', '/people/t_fan')).status).toBe(404);
  });
  it('registration runs the onboarding automation once', async () => {
    const u = await createUser('t_onboard');
    const n = await until(async () => {
      const l = (await inbox(u)).filter((x) => x.title === 'Welcome to Same Set');
      return l.length && l;
    });
    expect(n).toHaveLength(1);
  });
  it('profile cannot carry extra privileges', async () => {
    await call(fan, 'PUT', '/me/profile', { handle: 't_fan', displayName: 'Fan', staffRoles: ['super_admin'] });
    expect((await ok(fan, 'GET', '/me')).staffRoles).toEqual([]);
  });
});

describe('wallet', () => {
  let id: string;
  it('saves, edits and keeps cards private', async () => {
    id = (
      await ok(fan, 'POST', '/wallet', {
        artistName: 'Synthetic Act',
        concertName: 'Old show',
        date: '2019-05-04',
        memory: { favouriteSong: 'Song A', notes: 'secret' },
      })
    ).id;
    const [c] = await ok(fan, 'GET', '/wallet');
    expect(c).toMatchObject({ attendance: 'self_reported', visibility: 'private' });
    expect(c.recordNo).toMatch(/^SS-.{4}-.{4}$/);
    for (const u of [null, fan2]) expect((await call(u, 'GET', `/cards/${id}`)).status).toBe(404);
    expect(
      (await call(fan2, 'PUT', `/wallet/${id}`, { artistName: 'x', concertName: 'x', date: '2019-05-04' })).status,
    ).toBe(404);
    expect((await call(fan2, 'DELETE', `/wallet/${id}`)).status).toBe(404);
  });
  it('ignores attempts to claim verification', async () => {
    await ok(fan, 'PUT', `/wallet/${id}`, {
      artistName: 'Synthetic Act',
      concertName: 'Old show',
      date: '2019-05-04',
      visibility: 'public',
      attendance: 'station_verified',
      autographIds: ['x'],
      memory: { favouriteSong: 'Song A', notes: 'secret' },
    });
    const c = await ok(fan, 'GET', `/cards/${id}`);
    expect(c.attendance).toBe('self_reported');
    expect(c.autographs).toEqual([]);
  });
  it('a public card never shows private notes', async () => {
    const c = await ok(null, 'GET', `/cards/${id}`);
    expect(JSON.stringify(c)).not.toContain('secret');
    expect(c.memory.favouriteSong).toBe('Song A');
  });
});

describe('uploads', () => {
  const up = (u: TestUser, b: Buffer, x = {}) =>
    call(u, 'POST', '/media', { data: b.toString('base64'), purpose: 'memory', rights: 'own_work', ...x });
  it('re-encodes images, drops metadata and protects them', async () => {
    const img = await sharp({ create: { width: 60, height: 40, channels: 3, background: '#2f6bff' } })
      .withExif({ IFD0: { Copyright: 'GPS-SECRET' } })
      .png()
      .toBuffer();
    const r = await up(fan, img);
    expect(r.status).toBe(201);
    const got = await call(fan, 'GET', `/media/${r.body.id}`);
    expect(got.type).toContain('image/jpeg');
    expect(String(got.body)).not.toContain('GPS-SECRET');
    expect((await call(fan2, 'GET', `/media/${r.body.id}`)).status).toBe(404);
    expect(
      (
        await call(fan2, 'POST', '/wallet', {
          artistName: 'x',
          concertName: 'x',
          date: '2020-01-01',
          memory: { photoIds: [r.body.id] },
        })
      ).status,
    ).toBe(403);
  });
  it('rejects non-images and SVG', async () => {
    expect((await up(fan, Buffer.from('<?php system($_GET[0]); ?>'))).body.code).toBe('bad_image');
    expect(
      (
        await up(
          fan,
          Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><script>alert(1)</script></svg>'),
        )
      ).body.code,
    ).toBe('bad_image');
  });
  it('fans cannot add to the media library', async () =>
    expect((await up(fan, Buffer.from('x'), { purpose: 'cms' })).status).toBe(403));
});

describe('autographs', () => {
  let s: Awaited<ReturnType<typeof station>>, issued: string;
  beforeAll(async () => {
    s = await station(star, aid, { limit: 2, remote: true });
  });
  it('an unverified person cannot open a studio or sign', async () => {
    for (const [m, p] of [
      ['GET', `/studio/${aid}`],
      ['POST', `/studio/${aid}/editions`],
      ['POST', `/studio/${aid}/requests/x/issue`],
    ] as const)
      expect((await call(fan, m, p, m === 'GET' ? undefined : {})).status).toBe(403);
  });
  it('rejects forged and expired station codes', async () => {
    const t = Math.floor(Date.now() / 30000);
    for (const token of [
      '',
      'abc',
      `${t}.AAAAAAAAAAAAAAAAAAAAAA`,
      `${t - 5}.AAAAAAAAAAAAAAAAAAAAAA`,
      `${t + 1}.AAAAAAAAAAAAAAAAAAAAAA`,
    ])
      expect((await call(fan, 'POST', `/sign/${s.sessionId}/join`, { token })).body.code).toBe('qr_expired');
  });
  it('a station code works only for its own session', async () => {
    const o = await station(star, aid, { title: 'Other' });
    const { qr } = await ok(star, 'GET', `/studio/${aid}/sessions/${o.sessionId}`);
    expect((await call(fan, 'POST', `/sign/${s.sessionId}/join`, { token: qr.token })).status).toBe(403);
  });
  it('never exposes the session secret', async () => {
    expect(JSON.stringify(await ok(star, 'GET', `/studio/${aid}/sessions/${s.sessionId}`))).not.toContain('secret');
    expect(JSON.stringify(await ok(star, 'GET', `/studio/${aid}/sessions`))).not.toContain('secret');
  });
  it("checks the code on the fan's screen, then delivers to the wallet", async () => {
    const { qr } = await ok(star, 'GET', `/studio/${aid}/sessions/${s.sessionId}`);
    const j = await ok(fan, 'POST', `/sign/${s.sessionId}/join`, { token: qr.token });
    expect(
      (await call(star, 'POST', `/studio/${aid}/requests/${j.id}/issue`, { signature: ink, code: 'ZZZZ' })).body.code,
    ).toBe('code_mismatch');
    const r = await ok(star, 'POST', `/studio/${aid}/requests/${j.id}/issue`, { signature: ink, code: j.code });
    issued = r.id;
    expect(r.number).toBe(1);
    const card = (await ok(fan, 'GET', '/wallet')).find((c: any) => c.eventId === s.eventId);
    expect(card.attendance).toBe('station_verified');
    expect(card.autographs[0]).toMatchObject({ id: issued, authenticity: 'artist_authenticated' });
    expect(
      (await call(star, 'POST', `/studio/${aid}/requests/${j.id}/issue`, { signature: ink, code: j.code })).status,
    ).toBe(409);
    expect((await call(fan, 'DELETE', `/wallet/${card.id}`)).status).toBe(409);
    await until(async () => (await inbox(fan)).some((n) => n.title === 'Test Act signed for you'));
  });
  it('verifies publicly and independently with the published key', async () => {
    const v = await ok(null, 'GET', `/verify/${issued}`);
    expect(v).toMatchObject({ result: 'valid', artistName: 'Test Act', holder: null });
    expect(JSON.stringify(v)).not.toContain(fan.uid);
    const a = await readDoc(`autographs/${issued}`);
    const { keys } = await ok(null, 'GET', '/verify-keys');
    expect(createHash('sha256').update(a.payloadJson).digest('hex')).toBe(v.hash);
    expect(
      verify(
        null,
        Buffer.from(a.payloadJson),
        createPublicKey({ key: Buffer.from(keys[a.keyId], 'base64'), format: 'der', type: 'spki' }),
        Buffer.from(a.seal, 'base64'),
      ),
    ).toBe(true);
  });
  it('detects changes made straight in the database', async () => {
    const a = await readDoc(`autographs/${issued}`);
    await patchDoc(`autographs/${issued}`, { artistName: 'Somebody Famous' });
    expect((await ok(null, 'GET', `/verify/${issued}`)).artistName).toBe('Test Act');
    await patchDoc(`autographs/${issued}`, { payloadJson: a.payloadJson.replace('Test Act', 'Somebody Famous') });
    const v = await ok(null, 'GET', `/verify/${issued}`);
    expect(v.result).toBe('tampered');
    expect(v.artistName).toBeUndefined();
    await patchDoc('autographs/copied', {
      payloadJson: a.payloadJson,
      hash: a.hash,
      seal: a.seal,
      keyId: a.keyId,
      status: 'valid',
      recipientUid: fan2.uid,
      eventId: s.eventId,
      artistId: aid,
    });
    expect((await ok(null, 'GET', '/verify/copied')).result).toBe('tampered');
    await patchDoc(`autographs/${issued}`, { payloadJson: a.payloadJson, artistName: 'Test Act' });
    expect((await call(null, 'GET', '/verify/doesnotexist')).status).toBe(404);
  });
  it("labels a representative's signature as such, and only with permission", async () => {
    await ok(star, 'POST', `/studio/${aid}/team`, {
      handle: 't_rep',
      title: 'Tour manager',
      permissions: ['reports.export'],
    });
    const { qr } = await ok(rep, 'GET', `/studio/${aid}/sessions/${s.sessionId}`);
    const j = await ok(fan2, 'POST', `/sign/${s.sessionId}/join`, { token: qr.token });
    const go = () => call(rep, 'POST', `/studio/${aid}/requests/${j.id}/issue`, { signature: ink, code: j.code });
    expect((await go()).status).toBe(403);
    await ok(star, 'POST', `/studio/${aid}/team`, {
      handle: 't_rep',
      title: 'Tour manager',
      permissions: ['autographs.sign'],
    });
    const r = await go();
    expect(r.status).toBe(201);
    expect((await ok(null, 'GET', `/verify/${r.body.id}`)).authenticity).toBe('representative_issued');
    expect(
      (
        await call(rep, 'POST', `/studio/${aid}/team`, {
          handle: 't_fan',
          title: 'x',
          permissions: ['autographs.sign'],
        })
      ).status,
    ).toBe(403);
  });
  it('never issues past the edition limit, even at the same moment', async () => {
    const t = await station(star, aid, { title: 'Race', limit: 1 });
    const { qr } = await ok(star, 'GET', `/studio/${aid}/sessions/${t.sessionId}`);
    const js = await Promise.all(
      [fan, fan2].map((f) => ok(f, 'POST', `/sign/${t.sessionId}/join`, { token: qr.token })),
    );
    const rs = await Promise.all(
      js.map((j) => call(star, 'POST', `/studio/${aid}/requests/${j.id}/issue`, { signature: ink, code: j.code })),
    );
    expect(rs.map((r) => r.status).sort()).toEqual([201, 409]);
  });
  it('remote signing needs the saved concert', async () => {
    const t = await station(star, aid, { title: 'Past', date: day(-3), remote: true });
    expect((await call(fan, 'POST', `/editions/${t.editionId}/request`, {})).status).toBe(403);
    await ok(fan, 'POST', '/wallet', { eventId: t.eventId, artistName: 'x', concertName: 'x', date: '2020-01-01' });
    const r = await ok(fan, 'POST', `/editions/${t.editionId}/request`, { note: 'Row 3' });
    const q = await ok(star, 'GET', `/studio/${aid}/requests`);
    expect(q.map((x: any) => x.id)).toContain(r.id);
    const a = await ok(star, 'POST', `/studio/${aid}/requests/${r.id}/issue`, { signature: ink });
    expect((await ok(null, 'GET', `/verify/${a.id}`)).method).toBe('remote');
    const c = (await ok(fan, 'GET', '/wallet')).find((x: any) => x.eventId === t.eventId);
    expect(c).toMatchObject({ attendance: 'self_reported', concertName: 'Past' });
  });
  it('revocation keeps the history', async () => {
    expect(
      (await call(fan, 'POST', `/studio/${aid}/autographs/${issued}/revoke`, { note: 'because I want' })).status,
    ).toBe(403);
    await ok(star, 'POST', `/studio/${aid}/autographs/${issued}/revoke`, { note: 'Issued to the wrong person' });
    const v = await ok(null, 'GET', `/verify/${issued}`);
    expect(v.result).toBe('revoked');
    expect(v.history.map((h: any) => h.action)).toEqual(['issued', 'revoked']);
  });
});

describe('matching, connections and messages', () => {
  const prof = (h: string, x = {}) => ({
    handle: h,
    displayName: h,
    favouriteArtists: ['Synthetic Act', 'Other Act'],
    genres: ['Alternative R&B'],
    humour: ['Satire'],
    ...x,
  });
  it('shows only opted-in people, with true reasons', async () => {
    await ok(fan, 'PUT', '/me/profile', prof('t_fan'));
    await ok(fan2, 'PUT', '/me/profile', prof('t_fan2'));
    await ok(fan, 'PUT', '/me/settings', settings());
    expect((await ok(fan, 'GET', '/matches')).matches).toEqual([]);
    await ok(fan2, 'PUT', '/me/settings', settings({ matchOnHumour: false }));
    const { matches } = await ok(fan, 'GET', '/matches');
    expect(matches).toHaveLength(1);
    expect(matches[0].person.handle).toBe('t_fan2');
    expect(matches[0].reasons[0]).toContain('Synthetic Act');
    expect(JSON.stringify(matches)).not.toMatch(/satire/i);
    expect(JSON.stringify(matches)).not.toContain('example.test');
  });
  it('strangers cannot message; connections can; links in requests are refused', async () => {
    expect((await call(fan, 'POST', `/messages/${fan2.uid}`, { body: 'hi' })).status).toBe(403);
    await ok(fan, 'POST', `/connections/${fan2.uid}`);
    expect((await call(fan, 'POST', `/connections/${fan2.uid}/accept`)).status).toBe(404);
    await ok(fan2, 'POST', `/connections/${fan.uid}/accept`);
    expect((await ok(fan, 'POST', `/messages/${fan2.uid}`, { body: 'hi' })).status).toBe('open');
    await ok(rep, 'PUT', '/me/settings', settings({ messagesFrom: 'requests' }));
    expect((await call(fan, 'POST', `/messages/${rep.uid}`, { body: 'see https://x.test' })).status).toBe(400);
    expect((await ok(fan, 'POST', `/messages/${rep.uid}`, { body: 'hello' })).status).toBe('request');
    expect((await call(fan, 'POST', `/messages/${rep.uid}`, { body: 'hello?' })).body.code).toBe('request_pending');
  });
  it('posts stay within the audience', async () => {
    const { id } = await ok(fan, 'POST', '/posts', { body: 'For friends' });
    expect((await ok(fan2, 'GET', '/feed')).map((p: any) => p.id)).toContain(id);
    expect((await ok(rep, 'GET', '/feed')).map((p: any) => p.id)).not.toContain(id);
    expect((await call(rep, 'POST', `/posts/${id}/comments`, { body: 'x' })).status).toBe(404);
    await ok(fan2, 'POST', `/posts/${id}/comments`, { body: 'Nice' });
    await ok(fan2, 'POST', `/posts/${id}/react`);
    expect((await ok(fan, 'GET', '/feed')).find((p: any) => p.id === id)).toMatchObject({ reactions: 1, comments: 1 });
  });
  it('a card for a listed event can be shared once it is not private', async () => {
    const card = (await ok(fan, 'GET', '/wallet')).find((c: any) => c.eventId);
    const share = (cardId: string) => call(fan, 'POST', '/posts', { body: 'This night', cardId });
    expect((await share(card.id)).status).toBe(409);
    await ok(fan, 'PUT', `/wallet/${card.id}`, { ...card, visibility: 'connections' });
    expect((await share(card.id)).status).toBe(201);
    expect((await ok(fan2, 'GET', '/feed')).some((p: any) => p.body === 'This night')).toBe(true);
    expect((await share('x/../y')).status).toBe(400);
  });
  it('only the team can post as the artist', async () => {
    expect((await call(fan, 'POST', '/posts', { body: 'I am the artist', artistId: aid })).status).toBe(403);
    await ok(star, 'POST', '/posts', { body: 'Real news', artistId: aid });
    expect((await ok(null, 'GET', '/public/artists/test-act')).posts).toHaveLength(1);
  });
  it('blocking hides both people', async () => {
    await ok(fan2, 'POST', `/blocks/${fan.uid}`);
    expect((await call(fan, 'POST', `/messages/${fan2.uid}`, { body: 'hi' })).status).toBe(403);
    expect((await ok(fan, 'GET', '/matches')).matches.map((m: any) => m.person.handle)).not.toContain('t_fan2');
    expect((await call(fan, 'GET', '/people/t_fan2')).status).toBe(404);
  });
  it('unconfirmed email cannot contact anyone', async () => {
    const u = await createUser('t_unver', { verified: false });
    expect((await call(u, 'POST', `/messages/${rep.uid}`, { body: 'hi' })).body.code).toBe('email_unverified');
  });
});

describe('staff', () => {
  const roleUser = async (h: string, r: string) => {
    const u = await createUser(h);
    await grant(u, r);
    return u;
  };
  it('fans are refused everywhere', async () => {
    for (const p of [
      'r/crm',
      'r/content',
      'r/tickets',
      'r/automations',
      'users',
      'audit',
      'analytics',
      'reports',
      'applications',
      'ai',
      'autographs',
      'media',
      'automations/runs',
    ])
      expect((await call(fan, 'GET', `/staff/${p}`)).status, p).toBe(403);
  });
  it('each role stays in its lane', async () => {
    const m = await roleUser('t_mod', 'moderator'),
      a = await roleUser('t_plat', 'platform_admin');
    expect((await call(m, 'GET', '/staff/r/crm')).status).toBe(403);
    expect((await call(m, 'GET', '/staff/reports')).status).toBe(200);
    for (const u of [m, a])
      expect((await call(u, 'PUT', `/staff/users/${u.uid}/roles`, { roles: ['super_admin'] })).status).toBe(403);
    expect(
      (await call(a, 'POST', `/staff/users/${root.uid}/status`, { status: 'suspended', note: 'takeover' })).status,
    ).toBe(403);
    expect((await call(root, 'PUT', `/staff/users/${root.uid}/roles`, { roles: [] })).status).toBe(400);
  });
  it('an editor drafts; only a publisher publishes; versions restore', async () => {
    const e = await roleUser('t_editor', 'content_editor'),
      p = await roleUser('t_mkt', 'marketing_manager');
    const d = { title: 'First', slug: 'first-post', type: 'blog', body: 'One' };
    expect((await call(e, 'POST', '/staff/r/content', { ...d, status: 'published' })).status).toBe(403);
    const { id } = await ok(e, 'POST', '/staff/r/content', d);
    expect((await call(null, 'GET', '/public/content/first-post')).status).toBe(404);
    expect((await call(e, 'PATCH', `/staff/r/content/${id}`, { status: 'published' })).status).toBe(403);
    await ok(p, 'PATCH', `/staff/r/content/${id}`, { status: 'published' });
    expect((await ok(null, 'GET', '/public/content/first-post')).body).toBe('One');
    expect((await call(e, 'PATCH', `/staff/r/content/${id}`, { body: 'Sneaky' })).body.code).toBe('approved_locked');
    await ok(p, 'PATCH', `/staff/r/content/${id}`, { body: 'Two' });
    const h = (await ok(p, 'GET', `/staff/r/content/${id}`)).history;
    await ok(p, 'POST', `/staff/r/content/${id}/restore/${h[0].id}`);
    expect((await ok(null, 'GET', '/public/content/first-post')).body).toBe('One');
    expect((await call(e, 'POST', '/staff/r/content', d)).body.code).toBe('slug_taken');
  });
  it('approved content is scheduled by automation and published on time', async () => {
    const { id } = await ok(root, 'POST', '/staff/r/content', {
      title: 'Later',
      slug: 'later',
      type: 'blog',
      body: 'x',
      publishAt: new Date(Date.now() - 1000).toISOString(),
    });
    await ok(root, 'PATCH', `/staff/r/content/${id}`, { status: 'approved' });
    await until(async () => (await ok(root, 'GET', `/staff/r/content/${id}`)).status === 'scheduled').catch(
      async (e) => {
        console.log(
          'RUNS',
          JSON.stringify((await ok(root, 'GET', '/staff/automations/runs')).slice(0, 4)),
          await readAll('outbox', 'type', 'content.approved'),
        );
        throw e;
      },
    );
    expect((await ok(root, 'POST', '/staff/automations/tick')).published).toBe(1);
    expect((await call(null, 'GET', '/public/content/later')).status).toBe(200);
  });
  it('calendar installs once, filters, pages and exports', async () => {
    expect((await ok(root, 'POST', '/staff/calendar/install')).added).toBe(234);
    expect((await ok(root, 'POST', '/staff/calendar/install')).added).toBe(0);
    const a = await ok(root, 'GET', '/staff/r/calendar');
    expect(a.items[0].date).toBe('2027-01-01');
    const b = await ok(root, 'GET', `/staff/r/calendar?after=${a.next}`);
    expect(b.items[0].id).not.toBe(a.items.at(-1).id);
    expect((await ok(root, 'GET', '/staff/r/calendar?week=3')).items).toHaveLength(9);
    expect((await call(root, 'GET', '/staff/r/calendar?format=csv')).body.split('\r\n')).toHaveLength(235);
    expect((await call(root, 'GET', '/staff/r/calendar?format=ics')).body).toContain('BEGIN:VCALENDAR');
  });
  it('CRM is fed by real applications and searchable; export needs its own permission', async () => {
    await until(async () =>
      (await ok(root, 'GET', '/staff/r/crm?q=test')).items.find((x: any) => x.name === 'Test Act'),
    );
    const s = await roleUser('t_support', 'support_agent');
    expect((await call(s, 'GET', '/staff/r/crm')).status).toBe(200);
    expect((await call(s, 'GET', '/staff/r/crm?format=csv')).status).toBe(403);
    expect((await call(s, 'POST', '/staff/r/crm', { name: 'x' })).status).toBe(403);
  });
  it('tickets route to an agent and replies reach the fan', async () => {
    const t = await ok(rep, 'POST', '/tickets', {
      subject: 'Cannot scan',
      category: 'autograph',
      body: 'The code does not open.',
    });
    await until(async () => (await ok(root, 'GET', `/staff/r/tickets/${t.id}`)).assignee === 't_support');
    await ok(root, 'PATCH', `/staff/r/tickets/${t.id}`, { reply: 'Try the camera button.', status: 'waiting' });
    expect((await ok(rep, 'GET', '/tickets'))[0].reply).toBe('Try the camera button.');
  });
  it('moderation removes reported posts', async () => {
    const { id } = await ok(rep, 'POST', '/posts', { body: 'Bad post' });
    await ok(star, 'POST', '/reports', { targetType: 'post', targetId: id, reason: 'spam' });
    const [r] = await ok(root, 'GET', '/staff/reports');
    expect(r).toMatchObject({ excerpt: 'Bad post' });
    expect(r.reporterUid).toBeUndefined();
    await ok(root, 'POST', `/staff/reports/${r.id}/resolve`, { action: 'remove', note: 'Spam confirmed' });
    expect((await ok(rep, 'GET', '/feed')).map((p: any) => p.id)).not.toContain(id);
  });
  it('community events wait for review', async () => {
    const { id } = await ok(fan, 'POST', '/events/submit', {
      title: 'Garage gig',
      artistName: 'Nobody',
      venueName: 'Garage',
      city: 'Testville',
      country: 'Testland',
      date: day(9),
    });
    expect((await call(null, 'GET', `/public/events/${id}`)).status).toBe(404);
    await ok(root, 'PATCH', `/staff/r/events/${id}`, { status: 'published' });
    expect((await ok(null, 'GET', `/public/events/${id}`)).source).toBe('community');
    expect((await ok(null, 'GET', '/public/events?q=garage')).items).toHaveLength(1);
  });
  it('AI and ticketing say so when they are not connected', async () => {
    expect((await call(root, 'POST', '/staff/ai/copywriter', { brief: 'Write a caption for launch' })).body.code).toBe(
      'ai_unconfigured',
    );
    expect((await call(root, 'POST', '/staff/events/import', { keyword: 'jazz' })).body.code).toBe('not_configured');
  });
  it('analytics are counts of stored records', async () => {
    const t = (await ok(root, 'GET', '/staff/analytics')).totals;
    expect(t.verifiedArtists).toBe(1);
    expect(t.revoked).toBe(1);
  });
  it('suspension ends sessions', async () => {
    const u = await createUser('t_bad');
    await ok(root, 'POST', `/staff/users/${u.uid}/status`, { status: 'suspended', note: 'Repeated abuse' });
    expect([401, 403]).toContain((await call(u, 'GET', '/me')).status);
    const again = { ...u, ...(await signIn(u.email)) };
    expect((await call(again, 'GET', '/me')).body.code).toBe('suspended');
  });
  it('privileged actions are in the audit log', async () => {
    const a = (await ok(root, 'GET', '/staff/audit')).map((x: any) => x.action);
    expect(a).toEqual(expect.arrayContaining(['user.suspended', 'moderation.remove']));
  });
});

describe('abuse and privacy', () => {
  it('limits repeated actions', async () => {
    const u = await createUser('t_flood');
    const rs: number[] = [];
    for (let i = 0; i < 7; i++)
      rs.push(
        (await call(u, 'POST', '/tickets', { subject: 'Help me', category: 'other', body: 'Please help me now' }))
          .status,
      );
    expect(rs.slice(0, 5)).toEqual([201, 201, 201, 201, 201]);
    expect(rs[6]).toBe(429);
  });
  it('refuses path tricks and bad bodies', async () => {
    expect((await call(fan, 'GET', '/cards/..%2Fusers%2Fx')).status).toBe(400);
    expect((await call(fan, 'GET', '/staff/r/__proto__')).status).toBe(404);
    expect((await call(fan, 'POST', '/wallet', 'nope')).status).toBe(400);
  });
  it('deleting an account removes the person but keeps autograph integrity', async () => {
    const u = await createUser('t_leaver', { displayName: 'Leaving Person' });
    const s = await station(star, aid, { title: 'Last night' });
    const a = await joinAndSign(u, star, aid, s.sessionId);
    await ok(u, 'POST', `/connections/${fan.uid}`);
    await ok(fan, 'POST', `/connections/${u.uid}/accept`);
    await ok(u, 'POST', `/messages/${fan.uid}`, { body: 'Forget I said this' });
    await ok(u, 'DELETE', '/me');
    expect(JSON.stringify(await ok(fan, 'GET', '/conversations'))).not.toContain('Forget I said this');
    await expect(signIn(u.email)).rejects.toThrow();
    const v = await ok(null, 'GET', `/verify/${a.id}`);
    expect(v.result).toBe('valid');
    expect(v.holder).toBeNull();
    expect(JSON.stringify(v)).not.toContain('Leaving Person');
    expect(await ok(root, 'GET', '/staff/users?q=leaver')).toEqual([]);
  });
  it("export contains the person's own records and nobody else's", async () => {
    const x = await ok(fan, 'GET', '/me/export');
    expect(x.walletCards.length).toBeGreaterThan(0);
    expect(x.messagesSent.length).toBeGreaterThan(0);
    expect(x.walletCards.every((c: any) => c.ownerUid === fan.uid)).toBe(true);
    expect(x.user.email).toBe(fan.email);
  });
  it('an artist owner cannot vanish with a live artist', async () =>
    expect((await call(star, 'DELETE', '/me')).body.code).toBe('owns_artist'));
});
