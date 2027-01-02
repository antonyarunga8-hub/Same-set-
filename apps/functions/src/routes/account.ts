import { gunzipSync } from 'node:zlib';
import { Router } from 'express';
import { FieldValue } from 'firebase-admin/firestore';
import { z } from 'zod';
import {
  DEFAULT_SETTINGS,
  profileSchema,
  settingsSchema,
  ticketSchema,
  searchTokens,
  handleSchema,
} from '@same-set/core';
import { auth, bucket, db } from '../env';
import { reindex } from '../engine';
import {
  audit,
  canSeeProfile,
  connected,
  emit,
  fail,
  getDoc,
  getMany,
  limit,
  me,
  must,
  newId,
  now,
  parse,
  row,
  rows,
  type Doc,
} from '../lib';

export const account = Router();

account.post('/me/register', async (req, res) => {
  const t = req.token ?? fail(401, 'Sign in to continue.', 'unauthenticated');
  const b = parse(
    z.object({
      handle: handleSchema,
      displayName: z.string().trim().min(1).max(60),
      isAdult: z.literal(true, { error: 'You must be 18 or older.' }),
      acceptTerms: z.literal(true, { error: 'Accept the terms to continue.' }),
    }),
    req.body,
  );
  await limit(`register:${t.uid}`, 10, 3600);
  const profile = profileSchema.parse({ handle: b.handle, displayName: b.displayName });
  await db.runTransaction(async (tx) => {
    const [h, u] = await tx.getAll(db.doc(`handles/${b.handle}`), db.doc(`users/${t.uid}`));
    if (u!.exists) fail(409, 'You already have a profile.', 'exists');
    if (h!.exists) fail(409, 'That handle is taken.', 'handle_taken');
    tx.set(h!.ref, { uid: t.uid });
    tx.set(u!.ref, {
      email: t.email ?? '',
      status: 'active',
      staffRoles: [],
      settings: DEFAULT_SETTINGS,
      createdAt: now(),
      acceptedTermsAt: now(),
      consentLog: [],
      tokens: searchTokens(b.handle, b.displayName, t.email),
    });
    tx.set(db.doc(`profiles/${t.uid}`), {
      ...profile,
      visibility: DEFAULT_SETTINGS.profileVisibility,
      createdAt: now(),
    });
  });
  await reindex(t.uid);
  await emit('user.registered', { subjectUid: t.uid, name: b.displayName });
  res.status(201).json({ ok: true });
});

account.get('/me', async (req, res) => {
  const c = me(req);
  const [profile, owned, team] = await Promise.all([
    must(`profiles/${c.uid}`),
    rows(db.collection('artists').where('ownerUid', '==', c.uid)),
    db.collectionGroup('team').where('uid', '==', c.uid).get(),
  ]);
  const teamArtists = await getMany(
    'artists',
    team.docs.map((d) => d.data().artistId),
  );
  const artists = [
    ...owned.map((a) => ({ a, p: null as string[] | null })),
    ...team.docs.map((d) => ({ a: teamArtists.get(d.data().artistId)!, p: d.data().permissions as string[] })),
  ]
    .filter((x) => x.a)
    .map(({ a, p }) => ({
      id: a.id,
      name: a.name,
      slug: a.slug,
      verified: a.verified,
      owner: !p,
      permissions: p ?? [],
    }));
  res.json({
    uid: c.uid,
    email: c.token.email,
    emailVerified: !!c.token.email_verified,
    profile,
    settings: c.settings,
    staffRoles: c.user.staffRoles ?? [],
    permissions: [...c.staff],
    artists,
  });
});
account.put('/me/profile', async (req, res) => {
  const c = me(req);
  const b = parse(profileSchema, req.body);
  await limit(`profile:${c.uid}`, 30, 3600);
  if (b.photoId) await ownMedia(c.uid, [b.photoId]);
  await db.runTransaction(async (tx) => {
    const pr = db.doc(`profiles/${c.uid}`),
      cur = (await tx.get(pr)).data()!;
    if (cur.handle !== b.handle) {
      const h = db.doc(`handles/${b.handle}`);
      if ((await tx.get(h)).exists) fail(409, 'That handle is taken.', 'handle_taken');
      tx.set(h, { uid: c.uid });
      tx.delete(db.doc(`handles/${cur.handle}`));
    }
    tx.update(pr, b);
    tx.update(db.doc(`users/${c.uid}`), { tokens: searchTokens(b.handle, b.displayName, c.user.email) });
  });
  await reindex(c.uid);
  res.json({ ok: true });
});
account.put('/me/settings', async (req, res) => {
  const c = me(req);
  const b = parse(settingsSchema, req.body);
  const changed = (['marketing', 'analytics', 'ai'] as const)
    .filter((k) => b.consent[k] !== c.settings.consent[k])
    .map((k) => ({ purpose: k, granted: b.consent[k], at: now() }));
  await db
    .doc(`users/${c.uid}`)
    .update({ settings: b, ...(changed.length ? { consentLog: FieldValue.arrayUnion(...changed) } : {}) });
  await db.doc(`profiles/${c.uid}`).update({ visibility: b.profileVisibility });
  await reindex(c.uid);
  res.json({ ok: true });
});
account.post('/me/push-token', async (req, res) => {
  const c = me(req);
  const { token } = parse(z.object({ token: z.string().min(20).max(4096) }), req.body);
  await db.doc(`users/${c.uid}`).update({ pushTokens: [...new Set([...(c.user.pushTokens ?? []), token])].slice(-10) });
  res.json({ ok: true });
});
account.post('/me/notifications/read', async (req, res) => {
  const c = me(req);
  const q = await db.collection('notifications').where('uid', '==', c.uid).where('read', '==', false).limit(400).get();
  const b = db.batch();
  q.docs.forEach((d) => b.update(d.ref, { read: true }));
  await b.commit();
  res.json({ n: q.size });
});

/** Everything a person owns, in one place, so export and deletion can never drift apart. */
const OWNED: [string, string][] = [
  ['walletCards', 'ownerUid'],
  ['notifications', 'uid'],
  ['posts', 'authorUid'],
  ['media', 'ownerUid'],
  ['follows', 'uid'],
  ['tickets', 'requesterUid'],
  ['reports', 'reporterUid'],
  ['autographRequests', 'fanUid'],
  ['aiUsage', 'uid'],
  ['artistApplications', 'uid'],
  ['musicData', 'uid'],
  ['musicPlays', 'uid'],
  ['musicConnections', 'uid'],
  ['musicPrefs', 'uid'],
  ['consentEvents', 'uid'],
  ['learners', 'uid'],
  ['enrolments', 'uid'],
  ['attempts', 'uid'],
  ['submissions', 'uid'],
  ['practiceLog', 'uid'],
  ['studioSessions', 'uid'],
  ['portfolioItems', 'uid'],
  ['tutorTurns', 'uid'],
  ['mentoring', 'uid'],
  ['certificates', 'uid'],
  ['soundShelves', 'uid'],
  ['files', 'ownerUid'],
  ['entitlements', 'uid'],
  ['memberships', 'uid'],
];
/** Tax and accounting rules require payment records to be kept, so they are exported but not deleted with the account. */
const KEPT: [string, string][] = [
  ['payments', 'uid'],
  ['refunds', 'uid'],
];
/** Secrets never leave the server, and packed plays are opened so the export can be read. */
function readable(col: string, d: Doc): Doc {
  if (col === 'musicPlays')
    return { source: d.source, month: d.month, plays: JSON.parse(gunzipSync(d.data).toString()) };
  const { token: _, card: __, asked, ...x } = d;
  return asked ? { ...x, asked: d.submittedAt ? asked : asked.map((q: Doc) => q.prompt) } : x;
}
account.get('/me/export', async (req, res) => {
  const c = me(req);
  await limit(`export:${c.uid}`, 5, 86400);
  const out: Doc = {
    exportedAt: now(),
    user: { ...c.user, pushTokens: undefined, tokens: undefined },
    profile: await getDoc(`profiles/${c.uid}`),
  };
  for (const [col, k] of [...OWNED, ...KEPT])
    out[col] = (await rows(db.collection(col).where(k, '==', c.uid))).map((d) => readable(col, d));
  out.autographs = await rows(db.collection('autographs').where('recipientUid', '==', c.uid));
  out.connections = await rows(db.collection('connections').where('members', 'array-contains', c.uid));
  out.messagesSent = (await db.collectionGroup('messages').where('from', '==', c.uid).get()).docs.map(row);
  out.comments = (await db.collectionGroup('comments').where('authorUid', '==', c.uid).get()).docs.map(row);
  await audit(c.uid, 'account.export', `users/${c.uid}`);
  res.setHeader('Content-Disposition', 'attachment; filename="same-set-export.json"').json(out);
});
account.delete('/me', async (req, res) => {
  const c = me(req);
  if (Date.now() / 1000 - c.token.auth_time > 600)
    fail(401, 'For your safety, sign in again before deleting your account.', 'recent_login');
  if (
    (await rows(db.collection('artists').where('ownerUid', '==', c.uid).where('verified', '==', true).limit(1))).length
  )
    fail(409, 'You own a verified artist. Contact support to transfer or close it first.', 'owns_artist');
  if ((await rows(db.collection('payments').where('uid', '==', c.uid).where('state', '==', 'pending').limit(1))).length)
    fail(409, 'A payment is still being completed. Try again in a few minutes.', 'payment_pending');
  const w = db.bulkWriter();
  const handle = (await getDoc(`profiles/${c.uid}`))?.handle;
  for (const [col, k] of OWNED) {
    const q = await db.collection(col).where(k, '==', c.uid).get();
    for (const d of q.docs) {
      if (col === 'media' || col === 'files') await bucket().file(d.data().path).delete({ ignoreNotFound: true });
      if (col === 'posts' || col === 'walletCards') await db.recursiveDelete(d.ref, w);
      else void w.delete(d.ref);
    }
  }
  for (const d of (await db.collectionGroup('comments').where('authorUid', '==', c.uid).get()).docs)
    void w.delete(d.ref);
  for (const d of (await db.collectionGroup('messages').where('from', '==', c.uid).get()).docs)
    void w.update(d.ref, { body: '', deleted: true });
  for (const d of (await db.collectionGroup('team').where('uid', '==', c.uid).get()).docs) void w.delete(d.ref);
  for (const d of (await db.collectionGroup('reactions').where('uid', '==', c.uid).get()).docs) void w.delete(d.ref);
  for (const d of (await db.collectionGroup('members').where('uid', '==', c.uid).get()).docs) {
    void w.delete(d.ref);
    void w.update(d.ref.parent.parent!, { memberCount: FieldValue.increment(-1) });
  }
  for (const d of (await db.collection('connections').where('members', 'array-contains', c.uid).get()).docs)
    void w.delete(d.ref);
  // The last line of a conversation is copied into its list entry, so it must go too.
  for (const d of (await db.collection('conversations').where('members', 'array-contains', c.uid).get()).docs)
    void w.update(d.ref, { preview: '' });
  for (const k of ['by', 'target'])
    for (const d of (await db.collection('blocks').where(k, '==', c.uid).get()).docs) void w.delete(d.ref);
  for (const d of (await db.collection('cohorts').where('members', 'array-contains', c.uid).get()).docs)
    void w.update(d.ref, { members: FieldValue.arrayRemove(c.uid) });
  // Autographs stay: the sealed record holds only a random ID, which no longer leads to a person.
  for (const p of [
    `users/${c.uid}`,
    `profiles/${c.uid}`,
    `matchIndex/${c.uid}`,
    `crmContacts/${c.uid}`,
    `handles/${handle}`,
  ])
    void w.delete(db.doc(p));
  await w.close();
  await auth.deleteUser(c.uid);
  await audit('self', 'account.delete', c.uid);
  res.json({ ok: true });
});

export async function ownMedia(uid: string, ids: string[]) {
  const m = await getMany('media', ids);
  if (ids.some((i) => m.get(i)?.ownerUid !== uid)) fail(403, 'You can only use photos you uploaded.', 'forbidden');
}
account.get('/people/:handle', async (req, res) => {
  const h = await must(`handles/${parse(handleSchema, req.params.handle)}`, 'That profile');
  const viewer = req.ctx?.uid;
  const p = await must(`profiles/${h.uid}`, 'That profile');
  if (!(await canSeeProfile(viewer, h.uid, p.visibility)))
    fail(404, 'That profile was not found or is private.', 'not_found');
  const levels =
    viewer === h.uid
      ? ['private', 'connections', 'public']
      : viewer && (await connected(viewer, h.uid))
        ? ['connections', 'public']
        : ['public'];
  const cards = await rows(
    db.collection('walletCards').where('ownerUid', '==', h.uid).where('visibility', 'in', levels).limit(60),
  );
  const s = { ...DEFAULT_SETTINGS, ...(await getDoc(`users/${h.uid}`))?.settings };
  const self = viewer === h.uid;
  res.json({
    ...p,
    uid: h.uid,
    humour: self || s.matchOnHumour ? p.humour : [],
    personality: undefined,
    cards: cards
      .map(({ memory: _, autographImageId: __, ...x }) => x)
      .sort((a: Doc, b: Doc) => b.date.localeCompare(a.date)),
  });
});
account.post('/tickets', async (req, res) => {
  const c = me(req);
  const b = parse(ticketSchema, req.body);
  await limit(`ticket:${c.uid}`, 5, 3600);
  const id = newId();
  await db.doc(`tickets/${id}`).set({
    ...b,
    status: 'open',
    priority: 'normal',
    assignee: '',
    reply: '',
    requesterUid: c.uid,
    tokens: searchTokens(b.subject),
    createdAt: now(),
    updatedAt: now(),
    createdBy: c.uid,
    updatedBy: c.uid,
    archived: false,
  });
  await emit('ticket.created', { ticketId: id, subject: b.subject, category: b.category });
  res.status(201).json({ id });
});
account.get('/tickets', async (req, res) => {
  const c = me(req);
  res.json(
    (await rows(db.collection('tickets').where('requesterUid', '==', c.uid).limit(50)))
      .map(({ id, subject, status, body, reply, category, createdAt }) => ({
        id,
        subject,
        status,
        body,
        reply,
        category,
        createdAt,
      }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  );
});
