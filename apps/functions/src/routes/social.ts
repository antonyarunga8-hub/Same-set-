import { Router } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import { artistsToTry, match, postSchema, reportSchema, sharedStarters, type MatchSubject } from '@same-set/core';
import { db } from '../env';
import { ai } from '../ai';
import { reindex } from '../engine';
import {
  artistAccess,
  blocked,
  connected,
  emit,
  fail,
  getDoc,
  getMany,
  limit,
  me,
  meVerified,
  must,
  newId,
  notify,
  now,
  pairId,
  parse,
  people,
  pid,
  rows,
  type Ctx,
  type Doc,
} from '../lib';

export const social = Router();
const blockSet = async (uid: string) =>
  new Set([
    ...(await rows(db.collection('blocks').where('by', '==', uid))).map((b) => b.target),
    ...(await rows(db.collection('blocks').where('target', '==', uid))).map((b) => b.by),
  ]);
const links = (uid: string) => rows(db.collection('connections').where('members', 'array-contains', uid));
const other = (c: Doc, uid: string): string => c.members.find((m: string) => m !== uid);

social.get('/matches', async (req, res) => {
  const c = me(req);
  if (!c.settings.discoverable) {
    res.json({ enabled: false, matches: [] });
    return;
  }
  const mine = (await must(`matchIndex/${c.uid}`)) as unknown as MatchSubject;
  const I = db.collection('matchIndex').where('discoverable', '==', true);
  const found = new Map<string, Doc>();
  const qs = [
    mine.profile.genres.length && I.where('profile.genres', 'array-contains-any', mine.profile.genres).limit(200),
    mine.profile.favouriteArtists.length &&
      I.where('profile.favouriteArtists', 'array-contains-any', mine.profile.favouriteArtists).limit(200),
    mine.listening?.artists.length &&
      I.where('listening.artists', 'array-contains-any', mine.listening.artists.slice(0, 30)).limit(200),
    mine.communities?.length && I.where('communities', 'array-contains-any', mine.communities.slice(0, 30)).limit(200),
    mine.concerts.length && I.where('concerts', 'array-contains-any', mine.concerts.slice(0, 30)).limit(200),
    mine.profile.humour.length && I.where('profile.humour', 'array-contains-any', mine.profile.humour).limit(100),
  ];
  for (const q of qs) if (q) for (const d of await rows(q)) found.set(d.id, d);
  const [bl, cx] = await Promise.all([blockSet(c.uid), links(c.uid)]);
  const known = new Set(cx.map((x) => other(x, c.uid)));
  const acc = new Set(cx.filter((x) => x.status === 'accepted').map((x) => other(x, c.uid)));
  // Both people's choice of audience must allow it.
  const my = mine as unknown as Doc;
  const near = new Map<string, boolean>();
  const friend = async (d: Doc) => {
    if (!near.has(d.id))
      near.set(
        d.id,
        acc.size > 0 && (await links(d.id)).some((x) => x.status === 'accepted' && acc.has(other(x, d.id))),
      );
    return near.get(d.id)!;
  };
  const fits = async (a: Doc, b: Doc, d: Doc) =>
    a.audience === 'communities'
      ? (a.groupIds ?? []).some((g: string) => (b.groupIds ?? []).includes(g))
      : a.audience === 'mutual'
        ? friend(d)
        : true;
  const open: Doc[] = [];
  for (const d of found.values())
    if (d.id !== c.uid && !bl.has(d.id) && !known.has(d.id) && (await fits(d, my, d)) && (await fits(my, d, d)))
      open.push(d);
  const top = open
    .map((d) => ({ d, m: match(mine, d as unknown as MatchSubject) }))
    .filter((x) => x.m.score > 0)
    .sort((a, b) => b.m.score - a.m.score)
    .slice(0, 24);
  const who = await people(top.map((x) => x.d.id));
  const mutual = await Promise.all(
    top.map(async ({ d }) =>
      acc.size ? (await links(d.id)).filter((x) => x.status === 'accepted' && acc.has(other(x, d.id))).length : 0,
    ),
  );
  const today = now().slice(0, 10);
  const acts = [
    ...new Set(
      top.flatMap(({ m }) =>
        m.dimensions.flatMap((x) => (['music', 'listening', 'concerts'].includes(x.key) ? x.shared : [])),
      ),
    ),
  ].slice(0, 30);
  const events = acts.length
    ? (await rows(db.collection('events').where('artistName', 'in', acts).limit(100))).filter(
        (e) => e.status === 'published' && e.date >= today && !e.archived,
      )
    : [];
  res.json({
    enabled: true,
    compared: open.length,
    matches: top.map(({ d, m }, i) => {
      const sh = new Set(m.dimensions.flatMap((x) => x.shared));
      return {
        person: who(d.id),
        ...m,
        starters: sharedStarters(m),
        mutual: mutual[i],
        tryArtists: artistsToTry(mine, d as unknown as MatchSubject),
        events: events
          .filter((e) => sh.has(e.artistName))
          .slice(0, 2)
          .map((e) => ({ id: e.id, title: e.title, artistName: e.artistName, date: e.date, city: e.city })),
      };
    }),
  });
});
social.get('/matches/:uid', async (req, res) => {
  const c = me(req),
    u = pid(req, 'uid');
  res.json(await compat(c, u));
});
async function compat(c: Ctx, u: string) {
  if (await blocked(c.uid, u)) fail(404, 'That person was not found.');
  const [a, b] = await Promise.all([must(`matchIndex/${c.uid}`), must(`matchIndex/${u}`, 'That person')]);
  if (!b.discoverable && !(await connected(c.uid, u))) fail(404, 'That person was not found.');
  const m = match(a as unknown as MatchSubject, b as unknown as MatchSubject);
  return { ...m, starters: sharedStarters(m) };
}
social.post('/matches/:uid/starters', async (req, res) => {
  const c = me(req),
    u = pid(req, 'uid');
  const m = await compat(c, u);
  const them = (await getDoc(`users/${u}`))?.settings?.consent?.ai;
  if (!c.settings.consent.ai) fail(403, 'Turn on AI features in Settings first.', 'ai_consent');
  if (!them)
    fail(403, 'This person has not opted in to AI features. Use one of the shared-interest openers.', 'ai_consent');
  if (!m.reasons.length) fail(400, 'You have nothing in common on record yet.');
  const r = await ai(c, 'starters', {
    system:
      'You suggest friendly first messages between two adults who matched on music. Use only the shared facts supplied. Do not invent facts, flirt, mention scores, or ask for location or contact details. Reply with exactly three openers, one per line, no numbering.',
    prompt: `Shared facts:\n${m.reasons.join('\n')}`,
    effort: 'low',
  });
  res.json({
    generatedBy: r.model,
    starters: r.text
      .split('\n')
      .map((x) => x.replace(/^[-*\d.\s]+/, '').trim())
      .filter(Boolean)
      .slice(0, 3),
  });
});

social.get('/connections', async (req, res) => {
  const c = me(req);
  const [l, b] = await Promise.all([links(c.uid), rows(db.collection('blocks').where('by', '==', c.uid))]);
  const who = await people([...l.map((x) => other(x, c.uid)), ...b.map((x) => x.target)]);
  res.json({
    connections: l.map((x) => ({
      person: who(other(x, c.uid)),
      status: x.status,
      incoming: x.requestedBy !== c.uid,
      at: x.at,
    })),
    blocked: b.map((x) => who(x.target)),
  });
});
social.post('/connections/:uid', async (req, res) => {
  const c = meVerified(req),
    u = pid(req, 'uid');
  if (u === c.uid) fail(400, 'You cannot connect with yourself.');
  await limit(`connect:${c.uid}`, 30, 86400);
  const t = await must(`users/${u}`, 'That person');
  if (await blocked(c.uid, u)) fail(404, 'That person was not found.');
  const prof = await must(`profiles/${u}`);
  if (!t.settings?.discoverable && prof.visibility !== 'public')
    fail(403, 'This person is not accepting requests.', 'forbidden');
  const ref = db.doc(`connections/${pairId(c.uid, u)}`);
  const st = await db.runTransaction(async (x) => {
    const d = (await x.get(ref)).data();
    if (!d) {
      x.set(ref, { members: [c.uid, u].sort(), status: 'pending', requestedBy: c.uid, at: now() });
      return 'pending';
    }
    if (d.status === 'pending' && d.requestedBy === u) {
      x.update(ref, { status: 'accepted', at: now() });
      return 'accepted';
    }
    return fail(409, 'You are already connected, or a request is waiting.', 'exists');
  });
  const who = (await people([c.uid]))(c.uid);
  await notify(u, {
    kind: 'social',
    title: st === 'accepted' ? `${who.displayName} accepted` : `${who.displayName} wants to connect`,
    body: `@${who.handle}`,
    link: '/app/people',
  });
  res.status(201).json({ status: st });
});
social.post('/connections/:uid/accept', async (req, res) => {
  const c = me(req),
    u = pid(req, 'uid');
  const ref = db.doc(`connections/${pairId(c.uid, u)}`);
  await db.runTransaction(async (x) => {
    const d = (await x.get(ref)).data();
    if (d?.status !== 'pending' || d.requestedBy !== u) fail(404, 'There is no request to accept.');
    x.update(ref, { status: 'accepted', at: now() });
  });
  const who = (await people([c.uid]))(c.uid);
  await notify(u, {
    kind: 'social',
    title: `${who.displayName} accepted your request`,
    body: 'Say hello.',
    link: `/app/messages/${c.uid}`,
  });
  res.json({ ok: true });
});
social.delete('/connections/:uid', async (req, res) => {
  const c = me(req);
  await db.doc(`connections/${pairId(c.uid, pid(req, 'uid'))}`).delete();
  res.json({ ok: true });
});
social.post('/blocks/:uid', async (req, res) => {
  const c = me(req),
    u = pid(req, 'uid');
  if (u === c.uid) fail(400, 'You cannot block yourself.');
  const b = db.batch();
  b.set(db.doc(`blocks/${c.uid}_${u}`), { by: c.uid, target: u, at: now() });
  b.delete(db.doc(`connections/${pairId(c.uid, u)}`));
  await b.commit();
  res.json({ ok: true });
});
social.delete('/blocks/:uid', async (req, res) => {
  const c = me(req);
  await db.doc(`blocks/${c.uid}_${pid(req, 'uid')}`).delete();
  res.json({ ok: true });
});

social.get('/conversations', async (req, res) => {
  const c = me(req);
  const l = (await rows(db.collection('conversations').where('members', 'array-contains', c.uid).limit(200))).sort(
    (a, b) => b.lastAt.localeCompare(a.lastAt),
  );
  const who = await people(l.map((x) => other(x, c.uid)));
  const bl = await blockSet(c.uid);
  res.json(
    l
      .filter((x) => !bl.has(other(x, c.uid)))
      .map((x) => ({
        id: x.id,
        person: who(other(x, c.uid)),
        status: x.status,
        incoming: x.startedBy !== c.uid,
        preview: x.preview,
        lastAt: x.lastAt,
        unread: (x.unread?.[c.uid] ?? 0) as number,
      })),
  );
});
social.post('/messages/:uid', async (req, res) => {
  const c = meVerified(req),
    u = pid(req, 'uid');
  if (u === c.uid) fail(400, 'You cannot message yourself.');
  const { body } = parse(z.object({ body: z.string().trim().min(1).max(2000) }), req.body);
  await limit(`msg:${c.uid}`, 60, 300);
  if (await blocked(c.uid, u)) fail(403, 'You cannot message this person.', 'forbidden');
  const t = await must(`users/${u}`, 'That person');
  const conn = await connected(c.uid, u);
  const ref = db.doc(`conversations/${pairId(c.uid, u)}`);
  const cur = await getDoc(ref.path);
  if (!conn && !(cur?.status === 'open')) {
    if (cur && cur.startedBy === c.uid) fail(403, 'Wait for them to accept your message request.', 'request_pending');
    if (!cur) {
      if (t.settings?.messagesFrom !== 'requests' || !t.settings?.discoverable)
        fail(403, 'This person only accepts messages from connections.', 'forbidden');
      if (/https?:|www\./i.test(body)) fail(400, 'Message requests cannot contain links.');
      await limit(`msgreq:${c.uid}`, 10, 86400);
    }
  }
  const at = now(),
    m = ref.collection('messages').doc(),
    b = db.batch();
  const status = conn || cur ? 'open' : 'request';
  b.set(m, { from: c.uid, body, at });
  b.set(
    ref,
    {
      members: [c.uid, u].sort(),
      startedBy: cur?.startedBy ?? c.uid,
      status,
      preview: body.slice(0, 80),
      lastAt: at,
      unread: { [u]: FieldValue.increment(1), [c.uid]: 0 },
    },
    { merge: true },
  );
  await b.commit();
  const who = (await people([c.uid]))(c.uid);
  await notify(
    u,
    {
      kind: 'social',
      title: status === 'request' ? `Message request from ${who.displayName}` : `New message from ${who.displayName}`,
      body: '',
      link: `/app/messages/${c.uid}`,
    },
    `msg_${ref.id}_${u}_${Math.floor(Date.now() / 600_000)}`,
  );
  res.status(201).json({ id: m.id, conversationId: ref.id, status });
});
social.post('/conversations/:uid/:action', async (req, res) => {
  const c = me(req);
  const ref = db.doc(`conversations/${pairId(c.uid, pid(req, 'uid'))}`);
  const d = await must(ref.path, 'That conversation');
  const a = parse(z.enum(['read', 'accept', 'decline']), req.params.action);
  if (a === 'read') await ref.update({ [`unread.${c.uid}`]: 0 });
  else {
    if (d.status !== 'request' || d.startedBy === c.uid) fail(409, 'There is no request to answer.');
    if (a === 'accept') await ref.update({ status: 'open' });
    else await db.recursiveDelete(ref);
  }
  res.json({ ok: true });
});

const VISIBLE = async (c: Ctx, p: Doc): Promise<boolean> =>
  !p.removed &&
  !(await blocked(c.uid, p.authorUid)) &&
  (p.artistId
    ? true
    : p.communityId
      ? !!(await getDoc(`communities/${p.communityId}/members/${c.uid}`))
      : p.authorUid === c.uid || (await connected(c.uid, p.authorUid)));
async function post(c: Ctx, id: string) {
  const p = await must(`posts/${id}`, 'That post');
  return (await VISIBLE(c, p)) ? p : fail(404, 'That post was not found.');
}
social.get('/feed', async (req, res) => {
  const c = me(req);
  const cid =
    typeof req.query.community === 'string' && /^[\w-]+$/.test(req.query.community) ? req.query.community : '';
  const P = db.collection('posts').where('removed', '==', false);
  let list: Doc[] = [];
  if (cid) {
    if (!(await getDoc(`communities/${cid}/members/${c.uid}`)))
      fail(403, 'Join this community to read it.', 'not_member');
    list = await rows(P.where('communityId', '==', cid).orderBy('at', 'desc').limit(50));
  } else {
    const near = [
      c.uid,
      ...(await links(c.uid)).filter((x) => x.status === 'accepted').map((x) => other(x, c.uid)),
    ].slice(0, 300);
    const arts = (await rows(db.collection('follows').where('uid', '==', c.uid).limit(300))).map((f) => f.artistId);
    const chunk = (a: string[]) =>
      Array.from({ length: Math.ceil(a.length / 30) }, (_, i) => a.slice(i * 30, i * 30 + 30));
    for (const ids of chunk(near))
      list.push(
        ...(await rows(
          P.where('scope', '==', 'personal').where('authorUid', 'in', ids).orderBy('at', 'desc').limit(40),
        )),
      );
    for (const ids of chunk(arts))
      list.push(...(await rows(P.where('artistId', 'in', ids).orderBy('at', 'desc').limit(40))));
  }
  const bl = await blockSet(c.uid);
  list = list
    .filter((p) => !bl.has(p.authorUid))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 50);
  const [who, arts, cards, mine] = await Promise.all([
    people(list.map((p) => p.authorUid)),
    getMany(
      'artists',
      list.map((p) => p.artistId),
    ),
    getMany(
      'walletCards',
      list.map((p) => p.cardId),
    ),
    list.length ? db.getAll(...list.map((p) => db.doc(`posts/${p.id}/reactions/${c.uid}`))) : [],
  ]);
  res.json(
    list.map((p, i) => {
      const k = cards.get(p.cardId);
      return {
        id: p.id,
        body: p.body,
        at: p.at,
        reactions: p.reactions,
        comments: p.comments,
        reacted: !!mine[i]?.exists,
        mine: p.authorUid === c.uid,
        author: p.artistId ? null : who(p.authorUid),
        artist: p.artistId ? { name: arts.get(p.artistId)?.name, slug: arts.get(p.artistId)?.slug } : null,
        card:
          k && (k.visibility !== 'private' || k.ownerUid === c.uid)
            ? { id: k.id, artistName: k.artistName, concertName: k.concertName, date: k.date, recordNo: k.recordNo }
            : null,
      };
    }),
  );
});
social.post('/posts', async (req, res) => {
  const c = meVerified(req);
  const b = parse(postSchema, req.body);
  await limit(`post:${c.uid}`, 20, 3600);
  if (b.artistId) await artistAccess(req, b.artistId, 'posts.publish');
  if (b.communityId && !(await getDoc(`communities/${b.communityId}/members/${c.uid}`)))
    fail(403, 'Join this community first.', 'not_member');
  if (b.cardId) {
    const k = await must(`walletCards/${b.cardId}`);
    if (k.ownerUid !== c.uid) fail(403, 'You can only share your own cards.');
    if (k.visibility === 'private') fail(409, 'Change this card from private before sharing it.');
  }
  const id = newId();
  await db.doc(`posts/${id}`).set({
    ...b,
    authorUid: c.uid,
    scope: b.artistId ? 'artist' : b.communityId ? 'community' : 'personal',
    reactions: 0,
    comments: 0,
    removed: false,
    at: now(),
  });
  res.status(201).json({ id });
});
social.delete('/posts/:id', async (req, res) => {
  const c = me(req);
  const p = await must(`posts/${pid(req)}`);
  if (p.authorUid !== c.uid) fail(403, 'You can only delete your own posts.');
  await db.recursiveDelete(db.doc(`posts/${p.id}`));
  res.json({ ok: true });
});
social.post('/posts/:id/react', async (req, res) => {
  const c = me(req);
  const p = await post(c, pid(req));
  const r = db.doc(`posts/${p.id}/reactions/${c.uid}`);
  const on = await db.runTransaction(async (t) => {
    const had = (await t.get(r)).exists;
    if (had) t.delete(r);
    else t.set(r, { uid: c.uid, at: now() });
    t.update(db.doc(`posts/${p.id}`), { reactions: FieldValue.increment(had ? -1 : 1) });
    return !had;
  });
  res.json({ reacted: on });
});
social.get('/posts/:id/comments', async (req, res) => {
  const c = me(req);
  const p = await post(c, pid(req));
  const l = await rows(db.collection(`posts/${p.id}/comments`).orderBy('at').limit(200));
  const [who, bl] = await Promise.all([people(l.map((x) => x.authorUid)), blockSet(c.uid)]);
  res.json(
    l
      .filter((x) => !x.removed && !bl.has(x.authorUid))
      .map((x) => ({ id: x.id, body: x.body, at: x.at, author: who(x.authorUid) })),
  );
});
social.post('/posts/:id/comments', async (req, res) => {
  const c = meVerified(req);
  const p = await post(c, pid(req));
  const { body } = parse(z.object({ body: z.string().trim().min(1).max(1000) }), req.body);
  await limit(`comment:${c.uid}`, 40, 3600);
  const b = db.batch(),
    r = db.collection(`posts/${p.id}/comments`).doc();
  b.set(r, { authorUid: c.uid, body, at: now(), removed: false });
  b.update(db.doc(`posts/${p.id}`), { comments: FieldValue.increment(1) });
  await b.commit();
  if (p.authorUid !== c.uid)
    await notify(p.authorUid, {
      kind: 'social',
      title: 'New comment on your post',
      body: body.slice(0, 80),
      link: '/app/community',
    });
  res.status(201).json({ id: r.id });
});

social.get('/communities', async (req, res) => {
  const c = me(req);
  const l = await rows(db.collection('communities').limit(200));
  const mem = l.length ? await db.getAll(...l.map((x) => db.doc(`communities/${x.id}/members/${c.uid}`))) : [];
  res.json(l.map((x, i) => ({ ...x, joined: mem[i]!.exists })).sort((a: Doc, b: Doc) => b.memberCount - a.memberCount));
});
social.post('/communities', async (req, res) => {
  const c = meVerified(req);
  const b = parse(
    z.object({
      name: z.string().trim().min(3).max(60),
      about: z.string().trim().min(10).max(500),
      guidelines: z.string().trim().min(10).max(1000),
    }),
    req.body,
  );
  await limit(`community:${c.uid}`, 3, 86400);
  const id =
    b.name
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || newId();
  const ref = db.doc(`communities/${id}`);
  await db.runTransaction(async (t) => {
    if ((await t.get(ref)).exists) fail(409, 'A community with that name exists.', 'exists');
    t.set(ref, { ...b, createdBy: c.uid, memberCount: 1, createdAt: now() });
    t.set(ref.collection('members').doc(c.uid), { uid: c.uid, role: 'host', at: now() });
  });
  res.status(201).json({ id });
});
social.post('/communities/:id/:action', async (req, res) => {
  const c = me(req);
  const a = parse(z.enum(['join', 'leave']), req.params.action);
  const ref = db.doc(`communities/${pid(req)}`),
    m = ref.collection('members').doc(c.uid);
  await db.runTransaction(async (t) => {
    const [g, u] = await t.getAll(ref, m);
    if (!g!.exists) fail(404, 'That community was not found.');
    if (u!.exists === (a === 'join')) return;
    if (a === 'join') t.set(m, { uid: c.uid, role: 'member', at: now() });
    else t.delete(m);
    t.update(ref, { memberCount: FieldValue.increment(a === 'join' ? 1 : -1) });
  });
  await reindex(c.uid);
  res.json({ ok: true });
});

social.post('/follow/:id', async (req, res) => {
  const c = me(req);
  const a = await must(`artists/${pid(req)}`, 'That artist');
  const r = db.doc(`follows/${c.uid}_${a.id}`);
  const on = await db.runTransaction(async (t) => {
    const had = (await t.get(r)).exists;
    if (had) t.delete(r);
    else t.set(r, { uid: c.uid, artistId: a.id, at: now() });
    return !had;
  });
  res.json({ following: on });
});
social.get('/following', async (req, res) => {
  const c = me(req);
  const f = await rows(db.collection('follows').where('uid', '==', c.uid).limit(300));
  const m = await getMany(
    'artists',
    f.map((x) => x.artistId),
  );
  res.json([...m.values()].map(({ id, name, slug, photoId, genres }) => ({ id, name, slug, photoId, genres })));
});
social.post('/reports', async (req, res) => {
  const c = me(req);
  const b = parse(reportSchema, req.body);
  await limit(`report:${c.uid}`, 20, 86400);
  const id = newId();
  await db.doc(`reports/${id}`).set({ ...b, reporterUid: c.uid, status: 'open', createdAt: now() });
  await emit('report.created', { reportId: id, targetType: b.targetType, reason: b.reason });
  res.status(201).json({ id });
});
