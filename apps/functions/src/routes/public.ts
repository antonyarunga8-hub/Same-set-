import { Router } from 'express';
import { communityEventSchema, searchKey, searchTokens } from '@same-set/core';
import { aiConfigured } from '../ai';
import { db, env } from '../env';
import {
  canSeeProfile,
  fail,
  getDoc,
  limit,
  meVerified,
  must,
  newId,
  now,
  parse,
  people,
  pid,
  rows,
  type Doc,
} from '../lib';

export const pub = Router();
const PAGE = 24;
const event = (e: Doc) => ({
  id: e.id,
  title: e.title,
  artistId: e.artistId || null,
  artistName: e.artistName,
  tour: e.tour,
  kind: e.kind,
  venueName: e.venueName,
  city: e.city,
  country: e.country,
  date: e.date,
  startTime: e.startTime,
  ticketUrl: e.ticketUrl,
  description: e.description,
  organizer: e.organizer,
  source: e.source,
  provider: e.provider ?? null,
  status: e.status,
});
const artist = (a: Doc) => ({
  id: a.id,
  name: a.name,
  slug: a.slug,
  bio: a.bio,
  genres: a.genres,
  links: a.links,
  discography: a.discography ?? [],
  photoId: a.photoId ?? null,
  galleryIds: a.galleryIds ?? [],
  verifiedAt: a.verifiedAt,
});
const entry = (c: Doc) => ({
  id: c.id,
  slug: c.slug,
  type: c.type,
  title: c.title,
  summary: c.summary,
  body: c.body,
  seoTitle: c.seoTitle,
  seoDescription: c.seoDescription,
  socialImageId: c.socialImageId,
  publishedAt: c.publishedAt ?? c.updatedAt,
});

pub.get('/health', (_q, res) => {
  res.json({ ok: true, ai: aiConfigured(), eventsImport: !!env('TICKETMASTER_API_KEY') });
});
pub.get('/public/events', async (req, res) => {
  const q = searchKey(String(req.query.q ?? '')),
    past = req.query.when === 'past',
    after = String(req.query.after ?? '');
  const today = now().slice(0, 10);
  let x = db
    .collection('events')
    .where('status', 'in', past ? ['completed', 'published'] : ['published'])
    .where('date', past ? '<' : '>=', today);
  if (q) x = x.where('tokens', 'array-contains', q);
  if (['verified', 'partner', 'community'].includes(String(req.query.source)))
    x = x.where('source', '==', req.query.source);
  x = x.orderBy('date', past ? 'desc' : 'asc').orderBy('__name__', past ? 'desc' : 'asc');
  const [d, i] = after.split('~');
  if (d && i) x = x.startAfter(d, i);
  const l = await rows(x.limit(PAGE + 1));
  const page = l.slice(0, PAGE);
  const last = page.at(-1);
  res.json({ items: page.map(event), next: l.length > PAGE ? `${last!.date}~${last!.id}` : null });
});
pub.get('/public/events/:id', async (req, res) => {
  const e = await must(`events/${pid(req)}`, 'That event');
  if (!['published', 'completed', 'cancelled'].includes(e.status)) fail(404, 'That event was not found.');
  const n = (await db.collection('walletCards').where('eventId', '==', e.id).count().get()).data().count;
  const a = e.artistId ? await getDoc(`artists/${e.artistId}`) : null;
  res.json({ ...event(e), savedBy: n, artist: a?.verified ? { slug: a.slug, name: a.name } : null });
});
pub.post('/events/submit', async (req, res) => {
  const c = meVerified(req);
  await limit(`submit:${c.uid}`, 10, 86400);
  const b = parse(communityEventSchema, req.body);
  const id = newId();
  await db.doc(`events/${id}`).set({
    ...b,
    artistId: '',
    organizer: '',
    source: 'community',
    status: 'draft',
    tokens: searchTokens(b.title, b.artistName, b.city, b.venueName),
    createdAt: now(),
    updatedAt: now(),
    createdBy: c.uid,
    updatedBy: c.uid,
    archived: false,
  });
  res.status(201).json({ id });
});
/** Coming dates first, soonest at the top, then past dates with the latest at the top. */
const nextFirst = (x: Doc, y: Doc) => {
  const t = now().slice(0, 10),
    a = x.date >= t,
    b = y.date >= t;
  return a !== b ? (a ? -1 : 1) : a ? x.date.localeCompare(y.date) : y.date.localeCompare(x.date);
};
pub.get('/public/artists', async (req, res) => {
  const q = searchKey(String(req.query.q ?? ''));
  let x: FirebaseFirestore.Query = db.collection('artists').where('verified', '==', true);
  if (q) x = x.where('tokens', 'array-contains', q);
  res.json((await rows(x.orderBy('name').limit(60))).map(artist));
});
pub.get('/public/artists/:slug', async (req, res) => {
  const [a] = await rows(
    db.collection('artists').where('slug', '==', pid(req, 'slug')).where('verified', '==', true).limit(1),
  );
  if (!a) return fail(404, 'That artist was not found.', 'not_found');
  const [ev, posts, followers, eds, mine] = await Promise.all([
    rows(db.collection('events').where('artistId', '==', a.id).limit(100)),
    rows(
      db
        .collection('posts')
        .where('removed', '==', false)
        .where('artistId', '==', a.id)
        .orderBy('at', 'desc')
        .limit(10),
    ),
    db.collection('follows').where('artistId', '==', a.id).count().get(),
    rows(db.collection('editions').where('artistId', '==', a.id).limit(50)),
    req.ctx ? getDoc(`follows/${req.ctx.uid}_${a.id}`) : null,
  ]);
  res.json({
    ...artist(a),
    followers: followers.data().count,
    following: !!mine,
    events: ev
      .filter((e) => ['published', 'completed'].includes(e.status))
      .map(event)
      .sort(nextFirst),
    posts: posts.map(({ id, body, at }) => ({ id, body, at })),
    editions: eds.map(({ id, name, eventTitle, limit: l, issued, closed }) => ({
      id,
      name,
      eventTitle,
      limit: l,
      issued,
      closed,
    })),
  });
});
pub.get('/public/content', async (req, res) => {
  const t = String(req.query.types ?? 'blog')
    .split(',')
    .slice(0, 8);
  res.json(
    (await rows(db.collection('content').where('status', '==', 'published').where('type', 'in', t).limit(200)))
      .filter((c) => !c.archived)
      .map(entry)
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)),
  );
});
pub.get('/public/content/:slug', async (req, res) => {
  const [c] = await rows(
    db.collection('content').where('slug', '==', pid(req, 'slug')).where('status', '==', 'published').limit(1),
  );
  res.json(c && !c.archived ? entry(c) : fail(404, 'That page was not found.', 'not_found'));
});
pub.get('/events/:id/fans', async (req, res) => {
  // concert buddies: only people who opted in to concert matching
  const c = meVerified(req),
    id = pid(req);
  if (!c.settings.discoverable || !c.settings.matchOnConcerts) {
    res.json({ enabled: false, fans: [] });
    return;
  }
  const l = (
    await rows(
      db.collection('matchIndex').where('discoverable', '==', true).where('eventIds', 'array-contains', id).limit(40),
    )
  ).filter((x) => x.id !== c.uid);
  const out = [];
  const who = await people(l.map((x) => x.id));
  for (const x of l) if (await canSeeProfile(c.uid, x.id, 'public')) out.push(who(x.id));
  res.json({ enabled: true, fans: out });
});
