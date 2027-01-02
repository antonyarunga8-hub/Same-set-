import { Router } from 'express';
import { z } from 'zod';
import {
  analyse,
  HISTORY_SOURCES,
  importSchema,
  MUSIC_PROVIDER_IDS,
  MUSIC_PROVIDERS,
  musicPrefsSchema,
  isoDate,
  type MusicItem,
  type MusicProvider,
  type Play,
} from '@same-set/core';
import { db, EMULATED, env } from '../env';
import { reindex } from '../engine';
import {
  ADAPTERS,
  addPlays,
  allPlays,
  appleDeveloperToken,
  dropData,
  playDocs,
  saveConnection,
  spotifyFinish,
  spotifyStart,
  syncStage,
} from '../music';
import {
  audit,
  canSeeProfile,
  connected,
  fail,
  getDoc,
  getMany,
  limit,
  me,
  must,
  now,
  parse,
  rows,
  staff,
  type Doc,
} from '../lib';
import { handleSchema } from '@same-set/core';

export const music = Router();
const prov = (v: unknown) => parse(z.enum(MUSIC_PROVIDER_IDS), v) as MusicProvider;
const prefsOf = async (uid: string) => musicPrefsSchema.parse((await getDoc(`musicPrefs/${uid}`))?.prefs ?? {});
const need = async (p: MusicProvider) => {
  if (!(await ADAPTERS[p].configured()))
    fail(503, `${MUSIC_PROVIDERS[p].label} is not set up on this server yet.`, 'not_configured');
};

music.get('/music', async (req, res) => {
  const c = me(req);
  const [cons, data, plays, prefs] = await Promise.all([
    rows(db.collection('musicConnections').where('uid', '==', c.uid)),
    rows(db.collection('musicData').where('uid', '==', c.uid)),
    playDocs(c.uid),
    prefsOf(c.uid),
  ]);
  const providers = await Promise.all(
    MUSIC_PROVIDER_IDS.map(async (p) => {
      const x = cons.find((d) => d.provider === p);
      return {
        id: p,
        available: await ADAPTERS[p].configured(),
        connection: x
          ? {
              status: x.status,
              account: x.account,
              scope: x.scope,
              connectedAt: x.connectedAt,
              lastSyncAt: x.lastSyncAt,
              error: x.error,
              stages: x.stages,
            }
          : null,
        items: Object.fromEntries(
          data
            .filter((d) => d.provider === p)
            .map((d) => [d.stage, { at: d.at, count: d.items.length, top: d.items.slice(0, 50) }]),
        ),
      };
    }),
  );
  const files: Doc = {};
  for (const d of plays.docs) {
    const { source, month, n, at } = d.data();
    const f = (files[source] ??= { plays: 0, from: month, to: month, at });
    f.plays += n;
    if (month < f.from) f.from = month;
    if (month > f.to) f.to = month;
    if (at > f.at) f.at = at;
  }
  const z_ = data.find((d) => d.provider === 'shazam_file');
  res.json({
    providers,
    files,
    shazam: z_ ? { at: z_.at, count: z_.items.length, items: z_.items.slice(0, 100) } : null,
    prefs,
  });
});
music.put('/music/prefs', async (req, res) => {
  const c = me(req);
  const prefs = parse(musicPrefsSchema, req.body);
  const before = await prefsOf(c.uid);
  await db.doc(`musicPrefs/${c.uid}`).set({ uid: c.uid, prefs, at: now() });
  for (const k of ['service', 'history', 'communities'] as const)
    if (prefs.match[k] !== before.match[k])
      await db
        .collection('consentEvents')
        .add({ uid: c.uid, purpose: `match.${k}`, granted: prefs.match[k], at: now() });
  await reindex(c.uid);
  res.json({ ok: true });
});
music.post('/music/spotify/start', async (req, res) => {
  const c = me(req);
  await need('spotify');
  await limit(`music:${c.uid}`, 20, 3600);
  res.json({ url: await spotifyStart(c.uid) });
});
music.post('/music/spotify/finish', async (req, res) => {
  const c = me(req);
  await need('spotify');
  const b = parse(z.object({ code: z.string().min(1).max(2000), state: z.string().max(100) }), req.body);
  await spotifyFinish(c.uid, b.code, b.state);
  await audit(c.uid, 'music.connect', `musicConnections/${c.uid}_spotify`);
  res.json({ ok: true });
});
music.post('/music/apple/start', async (req, res) => {
  const c = me(req);
  await need('apple');
  await limit(`music:${c.uid}`, 20, 3600);
  const allowed = env('WEB_ORIGINS')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  if (!allowed.length && !EMULATED) fail(503, 'Apple Music is not set up on this server yet.', 'not_configured');
  res.json({ developerToken: await appleDeveloperToken(allowed) });
});
music.post('/music/apple/finish', async (req, res) => {
  const c = me(req);
  await need('apple');
  const b = parse(z.object({ userToken: z.string().min(10).max(4000) }), req.body);
  await saveConnection(c.uid, 'apple', { access: b.userToken }, 'library and recent plays');
  await audit(c.uid, 'music.connect', `musicConnections/${c.uid}_apple`);
  res.json({ ok: true });
});
/** The screen asks for one step at a time, so its progress is the number of steps the service has really answered. */
music.post('/music/:provider/sync/:stage', async (req, res) => {
  const c = me(req),
    p = prov(req.params.provider);
  const stage = parse(z.enum(MUSIC_PROVIDERS[p].stages as unknown as [string, ...string[]]), req.params.stage);
  await need(p);
  await limit(`sync:${c.uid}`, 120, 3600);
  const r = await syncStage(c.uid, p, stage);
  if (stage === MUSIC_PROVIDERS[p].stages.at(-1)) await reindex(c.uid);
  res.json(r);
});
music.delete('/music/:provider', async (req, res) => {
  const c = me(req),
    k = String(req.params.provider);
  if (k in HISTORY_SOURCES) {
    const w = db.bulkWriter();
    for (const d of (await playDocs(c.uid)).docs) if (d.data().source === k) void w.delete(d.ref);
    await w.close();
    if (k === 'shazam_file') await dropData(c.uid, k);
  } else await dropData(c.uid, prov(k));
  await reindex(c.uid);
  await audit(c.uid, 'music.disconnect', `musicConnections/${c.uid}_${k}`);
  res.json({ ok: true });
});
music.post('/music/import', async (req, res) => {
  const c = me(req);
  const b = parse(importSchema, req.body);
  await limit(`import:${c.uid}`, 200, 3600);
  const soon = new Date(Date.now() + 864e5).toISOString();
  const plays = b.plays.filter((p) => p.t < soon && p.t > '2000');
  if (b.source === 'shazam_file') {
    // A Shazam is a song someone recognised, not a play, so it never counts towards listening.
    const ref = db.doc(`musicData/${c.uid}_shazam_file_tags`);
    const had = ((await ref.get()).data()?.items ?? []) as MusicItem[];
    const all = new Map(had.map((i) => [`${i.at}|${i.name}`, i]));
    for (const p of plays) all.set(`${p.t}|${p.n}`, { name: p.n, artist: p.a, at: p.t });
    const items = [...all.values()].sort((x, y) => y.at!.localeCompare(x.at!)).slice(0, 4000);
    await ref.set({ uid: c.uid, provider: 'shazam_file', stage: 'tags', items, at: now() });
    res.json({ added: all.size - had.length, repeated: plays.length - (all.size - had.length) });
    return;
  }
  const r = await addPlays(c.uid, b.source, plays);
  res.json(r);
});
music.post('/music/import/done', async (req, res) => {
  await reindex(me(req).uid);
  res.json({ ok: true });
});
const range = (q: Doc) => {
  const to = q.to ? parse(isoDate, q.to) : now().slice(0, 10);
  const from = q.from ? parse(isoDate, q.from) : new Date(Date.parse(to) - 29 * 864e5).toISOString().slice(0, 10);
  const days = (Date.parse(to) - Date.parse(from)) / 864e5;
  if (days < 0) fail(400, 'The start date is after the end date.');
  if (days > 3700) fail(400, 'Choose ten years or less.');
  return { from, to };
};
music.get('/music/analytics', async (req, res) => {
  const c = me(req);
  const q = parse(
    z.object({
      from: z.string().optional(),
      to: z.string().optional(),
      by: z.enum(['day', 'week', 'month']).default('day'),
      source: z.enum(['all', 'spotify_file', 'apple_file']).default('all'),
      offset: z.coerce.number().int().min(-840).max(840).default(0),
    }),
    req.query,
  );
  const prefs = await prefsOf(c.uid);
  const plays = await allPlays(c.uid, q.source === 'all' ? undefined : [q.source]);
  const span = plays.reduce((s, p) => ({ first: p.t < s.first ? p.t : s.first, last: p.t > s.last ? p.t : s.last }), {
    first: '9',
    last: '',
  });
  const r = range({ ...q, to: q.to ?? (span.last.slice(0, 10) || undefined) });
  const a = analyse(plays, { ...r, by: q.by, offset: q.offset, hidden: prefs.hiddenArtists });
  const lib = await getDoc(`musicData/${c.uid}_apple_songs`);
  const g = new Map<string, number>();
  for (const i of (lib?.items ?? []) as MusicItem[]) i.genres?.forEach((x) => g.set(x, (g.get(x) ?? 0) + 1));
  res.json({
    ...a,
    available: plays.length
      ? { first: span.first.slice(0, 10), last: span.last.slice(0, 10), plays: plays.length }
      : null,
    library: lib
      ? {
          songs: lib.items.length,
          at: lib.at,
          genres: [...g]
            .sort((x, y) => y[1] - x[1])
            .slice(0, 10)
            .map(([name, songs]) => ({ name, songs })),
        }
      : null,
  });
});
/** The parts of someone's listening they chose to show, and nothing else. */
music.get('/people/:handle/music', async (req, res) => {
  const h = await must(`handles/${parse(handleSchema, req.params.handle)}`, 'That profile');
  const v = req.ctx?.uid;
  const p = await must(`profiles/${h.uid}`, 'That profile');
  if (!(await canSeeProfile(v, h.uid, p.visibility)))
    fail(404, 'That profile was not found or is private.', 'not_found');
  const prefs = await prefsOf(h.uid);
  const close = v === h.uid || (!!v && (await connected(v, h.uid)));
  const may = (k: keyof typeof prefs.profile) =>
    prefs.profile[k] === 'public' || (prefs.profile[k] === 'connections' && close);
  const any = (Object.keys(prefs.profile) as (keyof typeof prefs.profile)[]).some(may);
  const plays: Play[] = any ? await allPlays(h.uid) : [];
  if (!plays.length) {
    res.json(null);
    return;
  }
  const last = plays.reduce((m, x) => (x.t > m ? x.t : m), '').slice(0, 10);
  const a = analyse(plays, {
    ...range({ to: last, from: new Date(Date.parse(last) - 89 * 864e5).toISOString().slice(0, 10) }),
    by: 'month',
    hidden: prefs.hiddenArtists,
  });
  res.json({
    from: a.from,
    to: a.to,
    ...(may('hours') ? { hours: a.hours } : {}),
    ...(may('artists') ? { artists: a.artists.slice(0, 5).map((x) => x.name) } : {}),
    ...(may('genres') ? { genres: a.genres.slice(0, 5).map((x) => x.name) } : {}),
    ...(may('discoveries') ? { discoveries: a.discoveries.slice(0, 5).map((x) => x.name) } : {}),
  });
});
/** Health only: staff can see that a sync failed, never what someone listens to. */
music.get('/staff/music', async (req, res) => {
  staff(req, 'music.manage');
  const C = db.collection('musicConnections');
  const providers = await Promise.all(
    MUSIC_PROVIDER_IDS.map(async (p) => ({
      id: p,
      label: MUSIC_PROVIDERS[p].label,
      configured: await ADAPTERS[p].configured(),
      connected: (await C.where('provider', '==', p).where('status', '==', 'connected').count().get()).data().count,
      expired: (await C.where('provider', '==', p).where('status', '==', 'expired').count().get()).data().count,
    })),
  );
  const bad = await rows(C.where('error', '>', '').limit(100));
  const who = await getMany(
    'profiles',
    bad.map((x) => x.uid),
  );
  const consent = await rows(db.collection('consentEvents').orderBy('at', 'desc').limit(50));
  res.json({
    providers,
    failures: bad.map((x) => ({
      id: x.id,
      handle: who.get(x.uid)?.handle ?? null,
      provider: x.provider,
      status: x.status,
      error: x.error,
      lastSyncAt: x.lastSyncAt,
    })),
    imports: (await db.collection('musicPlays').count().get()).data().count,
    consent: consent.map((x) => ({ id: x.id, purpose: x.purpose, granted: x.granted, at: x.at })),
  });
});
