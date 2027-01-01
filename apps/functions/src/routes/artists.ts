import { Router } from 'express';
import { z } from 'zod';
import {
  artistApplicationSchema,
  artistEventSchema,
  artistProfileSchema,
  AUTHENTICITY,
  canonicalize,
  editionSchema,
  searchTokens,
  signatureSchema,
  teamMemberSchema,
  toCsv,
  type SignedPayload,
} from '@same-set/core';
import { db } from '../env';
import {
  artistAccess,
  audit,
  code,
  emit,
  fail,
  getDoc,
  getMany,
  limit,
  me,
  meVerified,
  must,
  newId,
  now,
  parse,
  people,
  pid,
  row,
  rows,
  type Doc,
} from '../lib';
import { checkSeal, checkStationToken, publicKeys, seal, stationToken } from '../signing';
import { publicAutograph } from './wallet';
import { randomBytes } from 'node:crypto';

export const artists = Router();
const byDate = (k: string) => (a: Doc, b: Doc) => String(b[k]).localeCompare(String(a[k]));
const count = async (q: FirebaseFirestore.Query) => (await q.count().get()).data().count;

// ---- onboarding ----
artists.post('/artists/apply', async (req, res) => {
  const c = meVerified(req);
  const b = parse(artistApplicationSchema, req.body);
  await limit(`apply:${c.uid}`, 5, 86400);
  if (
    (
      await rows(
        db.collection('artistApplications').where('uid', '==', c.uid).where('status', '==', 'pending').limit(1),
      )
    ).length
  )
    fail(409, 'Your application is already being reviewed.', 'exists');
  if ((await rows(db.collection('artists').where('slug', '==', b.slug).limit(1))).length)
    fail(409, 'That artist address is taken.', 'slug_taken');
  const id = newId();
  await db.doc(`artistApplications/${id}`).set({ ...b, uid: c.uid, status: 'pending', createdAt: now() });
  await emit('artist.applied', { subjectUid: c.uid, applicationId: id, name: b.name, email: b.contactEmail });
  res.status(201).json({ id });
});
artists.get('/artists/applications/mine', async (req, res) => {
  const c = me(req);
  res.json(
    (await rows(db.collection('artistApplications').where('uid', '==', c.uid)))
      .map(({ id, name, status, reason, createdAt }) => ({ id, name, status, reason, createdAt }))
      .sort(byDate('createdAt')),
  );
});

// ---- studio ----
artists.get('/studio/:artistId', async (req, res) => {
  const aid = pid(req, 'artistId');
  const { artist, owner, permissions } = await artistAccess(req, aid);
  const A = db.collection('autographs').where('artistId', '==', aid);
  const ev = await rows(db.collection('events').where('artistId', '==', aid).limit(300));
  const [issued, revoked, followers, pending, posts, editions, recent] = await Promise.all([
    count(A),
    count(A.where('status', '==', 'revoked')),
    count(db.collection('follows').where('artistId', '==', aid)),
    count(db.collection('autographRequests').where('artistId', '==', aid).where('status', '==', 'pending')),
    count(db.collection('posts').where('artistId', '==', aid)),
    rows(db.collection('editions').where('artistId', '==', aid).limit(200)),
    rows(A.orderBy('issuedAt', 'desc').limit(8)),
  ]);
  const savedCards = await Promise.all(
    ev.slice(0, 30).map((e) => count(db.collection('walletCards').where('eventId', '==', e.id))),
  );
  res.json({
    artist,
    owner,
    permissions,
    stats: {
      issued,
      revoked,
      followers,
      pending,
      posts,
      events: ev.length,
      savedToWallets: savedCards.reduce((a, b) => a + b, 0),
    },
    editions: editions.sort(byDate('createdAt')),
    events: ev.sort(byDate('date')),
    recent: recent.map(publicAutograph),
  });
});
artists.put('/studio/:artistId/profile', async (req, res) => {
  const aid = pid(req, 'artistId');
  const { ctx } = await artistAccess(req, aid, 'profile.edit');
  const b = parse(artistProfileSchema, req.body);
  const ids = [...b.galleryIds, ...(b.photoId ? [b.photoId] : [])];
  const m = await getMany('media', ids);
  if (ids.some((i) => m.get(i)?.artistId !== aid)) fail(403, 'Use photos uploaded to this artist.', 'forbidden');
  await db.doc(`artists/${aid}`).update({ ...b, updatedAt: now() });
  await audit(ctx.uid, 'artist.profile', `artists/${aid}`);
  res.json({ ok: true });
});
artists.get('/studio/:artistId/team', async (req, res) => {
  const aid = pid(req, 'artistId');
  await artistAccess(req, aid, 'team.manage');
  const t = await rows(db.collection(`artists/${aid}/team`));
  const who = await people(t.map((x) => x.id));
  res.json(t.map((x) => ({ ...x, person: who(x.id) })));
});
artists.post('/studio/:artistId/team', async (req, res) => {
  const aid = pid(req, 'artistId');
  const { ctx, artist, owner, permissions } = await artistAccess(req, aid, 'team.manage');
  const b = parse(teamMemberSchema, req.body);
  const h = await must(`handles/${b.handle}`, 'That person');
  if (h.uid === artist.ownerUid) fail(400, 'The artist already has every permission.');
  const had: string[] = (await getDoc(`artists/${aid}/team/${h.uid}`))?.permissions ?? [];
  if (
    !owner &&
    (h.uid === ctx.uid || [...b.permissions, ...had].some((p) => p === 'team.manage' || !permissions.includes(p)))
  )
    fail(403, 'You can only grant permissions you hold, and only the artist can add team managers.', 'forbidden');
  await db
    .doc(`artists/${aid}/team/${h.uid}`)
    .set({ uid: h.uid, artistId: aid, title: b.title, permissions: b.permissions, addedBy: ctx.uid, addedAt: now() });
  await audit(ctx.uid, 'team.set', `artists/${aid}/team/${h.uid}`, { permissions: b.permissions });
  res.status(201).json({ ok: true });
});
artists.delete('/studio/:artistId/team/:uid', async (req, res) => {
  const aid = pid(req, 'artistId'),
    u = pid(req, 'uid');
  const { ctx, owner } = await artistAccess(req, aid, 'team.manage');
  const m = await must(`artists/${aid}/team/${u}`);
  if (!owner && m.permissions.includes('team.manage'))
    fail(403, 'Only the artist can remove a team manager.', 'forbidden');
  await db.doc(`artists/${aid}/team/${u}`).delete();
  await audit(ctx.uid, 'team.remove', `artists/${aid}/team/${u}`);
  res.json({ ok: true });
});
artists.post('/studio/:artistId/events', async (req, res) => {
  const aid = pid(req, 'artistId');
  const { ctx, artist } = await artistAccess(req, aid, 'events.edit');
  const b = parse(artistEventSchema, req.body);
  const id = newId();
  await limit(`events:${ctx.uid}`, 60, 86400);
  await db
    .doc(`events/${id}`)
    .set({
      ...b,
      artistId: aid,
      artistName: artist.name,
      organizer: '',
      source: 'verified',
      status: 'published',
      tokens: searchTokens(b.title, artist.name, b.city, b.venueName),
      createdAt: now(),
      updatedAt: now(),
      createdBy: ctx.uid,
      updatedBy: ctx.uid,
      archived: false,
    });
  await emit('event.published', { eventId: id, title: b.title, date: b.date, city: b.city, source: 'verified' });
  await audit(ctx.uid, 'event.publish', `events/${id}`);
  res.status(201).json({ id });
});
artists.post('/studio/:artistId/events/:id/status', async (req, res) => {
  const aid = pid(req, 'artistId');
  const { ctx } = await artistAccess(req, aid, 'events.edit');
  const e = await must(`events/${pid(req)}`, 'That event');
  if (e.artistId !== aid) fail(404, 'That event was not found.');
  const { status } = parse(z.object({ status: z.enum(['completed', 'cancelled']) }), req.body);
  if (status === 'completed' && e.date > now().slice(0, 10)) fail(400, 'This event has not happened yet.');
  if (e.status !== 'published') fail(409, `This event is already ${e.status}.`);
  await db.doc(`events/${e.id}`).update({ status, updatedAt: now() });
  if (status === 'completed') await emit('event.completed', { eventId: e.id, title: e.title });
  await audit(ctx.uid, `event.${status}`, `events/${e.id}`);
  res.json({ ok: true });
});
artists.post('/studio/:artistId/editions', async (req, res) => {
  const aid = pid(req, 'artistId');
  const { ctx } = await artistAccess(req, aid, 'editions.manage');
  const b = parse(editionSchema, req.body);
  const e = await must(`events/${b.eventId}`, 'That event');
  if (e.artistId !== aid) fail(403, "Choose one of this artist's events.");
  const id = newId();
  await db
    .doc(`editions/${id}`)
    .set({
      ...b,
      artistId: aid,
      eventTitle: e.title,
      eventDate: e.date,
      issued: 0,
      closed: false,
      createdAt: now(),
      createdBy: ctx.uid,
    });
  await audit(ctx.uid, 'edition.create', `editions/${id}`, { limit: b.limit });
  res.status(201).json({ id });
});
artists.post('/studio/:artistId/editions/:id/close', async (req, res) => {
  const aid = pid(req, 'artistId');
  const { ctx } = await artistAccess(req, aid, 'editions.manage');
  const e = await must(`editions/${pid(req)}`);
  if (e.artistId !== aid) fail(404, 'That edition was not found.');
  await db.doc(`editions/${e.id}`).update({ closed: true });
  await audit(ctx.uid, 'edition.close', `editions/${e.id}`);
  res.json({ ok: true });
});

// ---- signing stations ----
artists.post('/studio/:artistId/sessions', async (req, res) => {
  const aid = pid(req, 'artistId');
  const { ctx } = await artistAccess(req, aid, 'editions.manage');
  const b = parse(
    z.object({ editionId: z.string().regex(/^[\w-]{1,40}$/), station: z.string().trim().min(1).max(60) }),
    req.body,
  );
  const e = await must(`editions/${b.editionId}`, 'That edition');
  if (e.artistId !== aid) fail(404, 'That edition was not found.');
  if (e.closed) fail(409, 'This edition is closed.');
  const id = newId();
  await db
    .doc(`sessions/${id}`)
    .set({
      artistId: aid,
      editionId: e.id,
      eventId: e.eventId,
      station: b.station,
      secret: randomBytes(32).toString('base64url'),
      status: 'open',
      openedBy: ctx.uid,
      openedAt: now(),
    });
  await audit(ctx.uid, 'session.open', `sessions/${id}`);
  res.status(201).json({ id });
});
artists.get('/studio/:artistId/sessions', async (req, res) => {
  const aid = pid(req, 'artistId');
  await artistAccess(req, aid);
  const s = await rows(db.collection('sessions').where('artistId', '==', aid).limit(100));
  const ed = await getMany(
    'editions',
    s.map((x) => x.editionId),
  );
  res.json(
    s
      .map(({ secret: _, ...x }) => ({
        ...x,
        edition: ed.get(x.editionId)?.name,
        eventTitle: ed.get(x.editionId)?.eventTitle,
      }))
      .sort(byDate('openedAt')),
  );
});
async function session(req: Parameters<typeof artistAccess>[0]) {
  const aid = pid(req, 'artistId');
  const a = await artistAccess(req, aid);
  const s = await must(`sessions/${pid(req)}`, 'That session');
  return s.artistId === aid ? { ...a, s, aid } : fail(404, 'That session was not found.');
}
artists.get('/studio/:artistId/sessions/:id', async (req, res) => {
  const { s } = await session(req);
  const edition = await must(`editions/${s.editionId}`);
  const q = await rows(
    db.collection('autographRequests').where('sessionId', '==', s.id).where('status', '==', 'pending').limit(200),
  );
  const who = await people(q.map((r) => r.fanUid));
  const { secret, ...pub } = s;
  res.json({
    ...pub,
    edition,
    qr: s.status === 'open' ? stationToken(secret, s.id) : null,
    queue: q
      .map((r) => ({ id: r.id, createdAt: r.createdAt, fan: who(r.fanUid) }))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
  });
});
artists.post('/studio/:artistId/sessions/:id/close', async (req, res) => {
  const { s, ctx } = await session(req);
  await artistAccess(req, s.artistId, 'editions.manage');
  await db.doc(`sessions/${s.id}`).update({ status: 'closed', closedAt: now() });
  await audit(ctx.uid, 'session.close', `sessions/${s.id}`);
  res.json({ ok: true });
});

async function request(fanUid: string, e: Doc, x: Doc) {
  const ref = db.doc(`autographRequests/${e.id}_${fanUid}`);
  return db.runTransaction(async (t) => {
    const r = (await t.get(ref)).data();
    if (r?.status === 'issued') fail(409, 'You already have this autograph.', 'exists');
    const d = {
      fanUid,
      artistId: e.artistId,
      editionId: e.id,
      eventId: e.eventId,
      eventTitle: e.eventTitle,
      editionName: e.name,
      code: r?.status === 'pending' ? r.code : code(4),
      status: 'pending',
      createdAt: now(),
      sessionId: null,
      note: '',
      ...x,
    };
    t.set(ref, d);
    return { id: ref.id, code: d.code };
  });
}
artists.post('/sign/:id/join', async (req, res) => {
  const c = me(req);
  await limit(`join:${c.uid}`, 20, 600);
  const { token } = parse(z.object({ token: z.string().max(80) }), req.body);
  const s = await must(`sessions/${pid(req)}`, 'That signing session');
  if (s.status !== 'open') fail(409, 'This signing session has closed.', 'closed');
  if (!checkStationToken(s.secret, s.id, token))
    fail(403, 'This code has expired. Scan the code on the signing table again.', 'qr_expired');
  const e = await must(`editions/${s.editionId}`);
  if (e.closed || e.issued >= e.limit) fail(409, 'This edition is fully issued.', 'sold_out');
  res
    .status(201)
    .json({
      ...(await request(c.uid, e, { method: 'station', sessionId: s.id })),
      station: s.station,
      eventTitle: e.eventTitle,
      editionName: e.name,
    });
});
artists.get('/editions/remote', async (req, res) => {
  const c = me(req);
  const ev = [
    ...new Set(
      (await rows(db.collection('walletCards').where('ownerUid', '==', c.uid).limit(500)))
        .map((x) => x.eventId)
        .filter(Boolean),
    ),
  ].slice(0, 30);
  res.json(
    ev.length
      ? (
          await rows(
            db
              .collection('editions')
              .where('eventId', 'in', ev)
              .where('remoteAllowed', '==', true)
              .where('closed', '==', false),
          )
        ).filter((e) => e.issued < e.limit)
      : [],
  );
});
artists.post('/editions/:id/request', async (req, res) => {
  const c = meVerified(req);
  await limit(`remote:${c.uid}`, 20, 86400);
  const { note } = parse(z.object({ note: z.string().trim().max(300).default('') }), req.body);
  const e = await must(`editions/${pid(req)}`, 'That edition');
  if (!e.remoteAllowed || e.closed || e.issued >= e.limit)
    fail(409, 'This edition is not open for remote requests.', 'closed');
  if (e.eventDate > now().slice(0, 10)) fail(409, 'Remote signing opens after the concert.');
  if (!(await getDoc(`walletCards/${c.uid}_${e.eventId}`))) fail(403, 'Save this concert to your wallet first.');
  res.status(201).json(await request(c.uid, e, { method: 'remote', note }));
});
artists.get('/requests/mine', async (req, res) => {
  const c = me(req);
  res.json(
    (await rows(db.collection('autographRequests').where('fanUid', '==', c.uid).limit(100)))
      .map(({ id, status, code: k, editionName, eventTitle, autographId, method, declineReason, createdAt }) => ({
        id,
        status,
        code: k,
        editionName,
        eventTitle,
        autographId,
        method,
        declineReason,
        createdAt,
      }))
      .sort(byDate('createdAt')),
  );
});
artists.get('/studio/:artistId/requests', async (req, res) => {
  const aid = pid(req, 'artistId');
  await artistAccess(req, aid, 'autographs.sign');
  const q = await rows(
    db
      .collection('autographRequests')
      .where('artistId', '==', aid)
      .where('status', '==', 'pending')
      .where('method', '==', 'remote')
      .limit(200),
  );
  const who = await people(q.map((r) => r.fanUid));
  res.json(q.map((r) => ({ ...r, fan: who(r.fanUid) })).sort(byDate('createdAt')));
});
artists.post('/studio/:artistId/requests/:id/decline', async (req, res) => {
  const aid = pid(req, 'artistId');
  const { ctx } = await artistAccess(req, aid, 'autographs.sign');
  const r = await must(`autographRequests/${pid(req)}`);
  if (r.artistId !== aid || r.status !== 'pending') fail(409, 'This request is no longer waiting.');
  const { reason } = parse(z.object({ reason: z.string().trim().max(200).default('') }), req.body);
  await db.doc(`autographRequests/${r.id}`).update({ status: 'declined', declineReason: reason });
  await audit(ctx.uid, 'request.decline', `autographRequests/${r.id}`);
  res.json({ ok: true });
});

artists.post('/studio/:artistId/requests/:id/issue', async (req, res) => {
  const aid = pid(req, 'artistId'),
    rid = pid(req);
  const { ctx, artist, owner } = await artistAccess(req, aid, 'autographs.sign');
  const { signature, code: typed } = parse(
    z.object({ signature: signatureSchema, code: z.string().trim().toUpperCase().max(8).default('') }),
    req.body,
  );
  await limit(`issue:${ctx.uid}`, 1200, 3600);
  const autographId = newId();
  const rref = db.doc(`autographRequests/${rid}`);
  const out = await db.runTransaction(async (t) => {
    const r = (await t.get(rref)).data();
    if (!r || r.artistId !== aid) return fail(404, 'That request was not found.', 'not_found');
    if (r.status !== 'pending') fail(409, 'This request was already handled.', 'handled');
    if (r.fanUid === ctx.uid) fail(403, 'You cannot sign for yourself.', 'forbidden');
    if (r.method === 'station' && typed !== r.code)
      fail(403, "That code does not match the fan's screen.", 'code_mismatch');
    const eref = db.doc(`editions/${r.editionId}`),
      cardRef = db.doc(`walletCards/${r.fanUid}_${r.eventId}`);
    const [ed, evd, cd, sd, ud] = await t.getAll(
      eref,
      db.doc(`events/${r.eventId}`),
      cardRef,
      db.doc(`sessions/${r.sessionId ?? '_'}`),
      db.doc(`users/${r.fanUid}`),
    );
    const e = ed!.data()!,
      ev = evd!.data()!;
    if (!ud!.exists) fail(410, 'This fan closed their account.');
    if (r.method === 'station' && sd!.data()?.status !== 'open')
      fail(409, 'This signing session has closed.', 'closed');
    if (e.closed || e.issued >= e.limit) fail(409, 'This edition is fully issued.', 'sold_out');
    const issuedAt = now(),
      number = e.issued + 1;
    const payload: SignedPayload = {
      v: 1,
      id: autographId,
      artistId: aid,
      artistName: artist.name,
      signerUid: ctx.uid,
      authenticity: owner ? 'artist_authenticated' : 'representative_issued',
      recipientUid: r.fanUid,
      eventId: r.eventId,
      eventTitle: ev.title,
      eventDate: ev.date,
      editionId: r.editionId,
      editionNumber: number,
      method: r.method,
      issuedAt,
      signature,
    };
    const s = await seal(payload);
    const a = db.doc(`autographs/${autographId}`);
    const { signature: sig, ...flat } = payload;
    t.set(a, {
      ...flat,
      signature: JSON.stringify(sig),
      editionName: e.name,
      editionLimit: e.limit,
      status: 'valid',
      ...s,
    });
    t.set(a.collection('history').doc(), {
      action: 'issued',
      by: ctx.uid,
      role: flat.authenticity,
      at: issuedAt,
      note: '',
    });
    t.update(eref, { issued: number });
    t.update(rref, { status: 'issued', autographId, issuedAt });
    const ids: string[] = cd!.data()?.autographIds ?? [];
    if (cd!.exists)
      t.update(cardRef, {
        autographIds: [...ids, autographId],
        ...(r.method === 'station' ? { attendance: 'station_verified' } : {}),
        updatedAt: issuedAt,
      });
    else
      t.set(cardRef, {
        eventId: r.eventId,
        artistName: ev.artistName,
        concertName: ev.title,
        tour: ev.tour ?? '',
        venue: ev.venueName ?? '',
        city: ev.city,
        country: ev.country,
        date: ev.date,
        category: 'Concert',
        favourite: false,
        visibility: 'private',
        autographImageId: null,
        memory: {
          favouriteMoment: '',
          favouriteSong: '',
          experience: '',
          friends: [],
          interactions: '',
          notes: '',
          photoIds: [],
        },
        ownerUid: r.fanUid,
        recordNo: `SS-${code(4)}-${code(4)}`,
        attendance: r.method === 'station' ? 'station_verified' : 'self_reported',
        autographIds: [autographId],
        createdAt: issuedAt,
        updatedAt: issuedAt,
      });
    return { id: autographId, number, fanUid: r.fanUid, cardId: cardRef.id, eventTitle: ev.title };
  });
  await audit(ctx.uid, 'autograph.issue', `autographs/${autographId}`, {
    number: out.number,
    authenticity: owner ? 'artist_authenticated' : 'representative_issued',
  });
  await emit('autograph.issued', {
    subjectUid: out.fanUid,
    kind: 'autographs',
    artistName: artist.name,
    eventTitle: out.eventTitle,
    link: `/app/wallet/${out.cardId}`,
  });
  res.status(201).json({ id: out.id, number: out.number });
});
artists.get('/studio/:artistId/autographs', async (req, res) => {
  const aid = pid(req, 'artistId');
  const { ctx } = await artistAccess(req, aid, 'reports.export');
  const list = await rows(
    db
      .collection('autographs')
      .where('artistId', '==', aid)
      .orderBy('issuedAt', 'desc')
      .limit(req.query.format === 'csv' ? 10000 : 200),
  );
  if (req.query.format === 'csv') {
    await audit(ctx.uid, 'autographs.export', `artists/${aid}`, { rows: list.length });
    res
      .type('text/csv')
      .attachment('autographs.csv')
      .send(
        toCsv(list, [
          'id',
          'editionName',
          'editionNumber',
          'eventTitle',
          'eventDate',
          'authenticity',
          'method',
          'issuedAt',
          'status',
          'hash',
        ]),
      );
    return;
  }
  res.json(list.map(publicAutograph));
});
artists.post('/studio/:artistId/autographs/:id/:action', async (req, res) => {
  const aid = pid(req, 'artistId');
  const { ctx } = await artistAccess(req, aid, 'autographs.correct');
  const a = await must(`autographs/${pid(req)}`, 'That autograph');
  if (a.artistId !== aid) fail(404, 'That autograph was not found.');
  await changeAutograph(a, ctx.uid, parse(z.enum(['revoke', 'correct']), req.params.action), req.body, 'artist_team');
  res.json({ ok: true });
});
/** The sealed payload never changes. Revocations and corrections are added to the history beside it. */
export async function changeAutograph(a: Doc, by: string, action: 'revoke' | 'correct', body: unknown, role: string) {
  const { note } = parse(
    z.object({ note: z.string().trim().min(5, 'Give a reason of at least 5 characters').max(500) }),
    body,
  );
  if (a.status === 'revoked') fail(409, 'This autograph is already revoked.');
  const ref = db.doc(`autographs/${a.id}`),
    b = db.batch();
  b.update(ref, action === 'revoke' ? { status: 'revoked', revokedAt: now() } : { correction: note });
  b.create(ref.collection('history').doc(), {
    action: action === 'revoke' ? 'revoked' : 'corrected',
    by,
    role,
    at: now(),
    note,
  });
  await b.commit();
  await audit(by, `autograph.${action}`, `autographs/${a.id}`, { note });
}

// ---- public verification ----
artists.get('/verify-keys', async (_req, res) => {
  res.json({ algorithm: 'Ed25519', encoding: 'spki-der-base64', keys: await publicKeys() });
});
artists.get('/verify/:id', async (req, res) => {
  const a = await getDoc(`autographs/${pid(req)}`);
  if (!a) return fail(404, 'No autograph has this ID. It may be a forgery.', 'not_found');
  const intact = await checkSeal(a);
  const history = (await db.collection(`autographs/${a.id}/history`).orderBy('at').get()).docs
    .map(row)
    .map(({ action, role, at, note }) => ({ action, role, at, note }));
  const card = await getDoc(`walletCards/${a.recipientUid}_${a.eventId}`);
  const holder = card?.visibility === 'public' ? ((await getDoc(`profiles/${a.recipientUid}`))?.handle ?? null) : null;
  const art = await getDoc(`artists/${a.artistId}`);
  // Shown facts come from the sealed bytes, never from the editable copy beside them.
  const p: Doc = intact ? JSON.parse(a.payloadJson) : {};
  const sealed = canonicalize(p) === a.payloadJson;
  res.json({
    id: a.id,
    result: !intact || !sealed ? 'tampered' : a.status === 'revoked' ? 'revoked' : 'valid',
    ...(intact
      ? {
          artistName: p.artistName,
          artistSlug: art?.slug ?? null,
          authenticity: p.authenticity,
          authenticityLabel: AUTHENTICITY[p.authenticity as keyof typeof AUTHENTICITY].label,
          eventTitle: p.eventTitle,
          eventDate: p.eventDate,
          editionNumber: p.editionNumber,
          editionName: a.editionName,
          editionLimit: a.editionLimit,
          method: p.method,
          issuedAt: p.issuedAt,
          signature: p.signature,
        }
      : {}),
    holder,
    hash: a.hash,
    seal: a.seal,
    keyId: a.keyId,
    payloadHashOnly: !!a.hash,
    history,
  });
});
