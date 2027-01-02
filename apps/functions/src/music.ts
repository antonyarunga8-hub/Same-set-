import { createHash, createPrivateKey, randomBytes, sign } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import { MUSIC_PROVIDERS, type MusicItem, type MusicProvider, type Play } from '@same-set/core';
import { db } from './env';
import { fail, getDoc, notify, now, rows, type Doc } from './lib';
import { conf, http, lock, origin, unlock, type Reply } from './vault';

/** Thrown when the person must connect again. Anything else is a passing fault and may be retried. */
export class Expired extends Error {}
const uniq = (l: MusicItem[]) => [...new Map(l.map((x) => [`${x.artist ?? ''}\n${x.name}`, x])).values()];
const clean = (x: unknown, n = 200) =>
  String(x ?? '')
    .trim()
    .slice(0, n);
const link = (x: unknown) => (/^https:\/\//.test(String(x)) ? String(x).slice(0, 300) : undefined);

interface Adapter {
  configured(): Promise<boolean>;
  /** Returns who the account belongs to, so the screen can say so. */
  account(t: Doc): Promise<string>;
  stage(t: Doc, stage: string): Promise<MusicItem[]>;
}
const read = (r: Reply, what: string): any => {
  if (r.status === 401) throw new Expired();
  if (r.status === 403) throw new Error(`${what} did not allow this. Check the permissions you gave.`);
  if (r.status === 429) throw new Error(`${what} is asking us to slow down. Try again later.`);
  if (r.status < 200 || r.status > 299) throw new Error(`${what} did not answer. Try again later.`);
  return r.body;
};

// ---- Spotify ----
export const SPOTIFY_SCOPES = 'user-top-read user-read-recently-played user-library-read playlist-read-private';
const spotifyCall = async (t: Doc, path: string) =>
  read(
    await http(`${await origin('SPOTIFY_API', 'https://api.spotify.com')}/v1${path}`, {
      headers: { Authorization: `Bearer ${t.access}` },
    }),
    'Spotify',
  );
const track = (x: any): MusicItem => ({
  name: clean(x?.name),
  artist: clean(x?.artists?.[0]?.name),
  url: link(x?.external_urls?.spotify),
});
const spotify: Adapter = {
  configured: async () =>
    !!(
      (await conf('SPOTIFY_CLIENT_ID')) &&
      (await conf('SPOTIFY_CLIENT_SECRET')) &&
      (await conf('SPOTIFY_REDIRECT_URI'))
    ),
  account: async (t) => clean((await spotifyCall(t, '/me')).display_name, 80) || 'Your Spotify account',
  async stage(t, s) {
    switch (s) {
      case 'profile':
        return [{ name: await spotify.account(t) }];
      case 'topArtists':
        return (await spotifyCall(t, '/me/top/artists?limit=50&time_range=medium_term')).items.map((x: any) => ({
          name: clean(x.name),
          url: link(x.external_urls?.spotify),
        }));
      case 'topTracks':
        return (await spotifyCall(t, '/me/top/tracks?limit=50&time_range=medium_term')).items.map(track);
      case 'recent':
        return (await spotifyCall(t, '/me/player/recently-played?limit=50')).items.map((x: any) => ({
          ...track(x.track),
          at: x.played_at,
        }));
      case 'saved':
        return (await spotifyCall(t, '/me/tracks?limit=50')).items.map((x: any) => ({
          ...track(x.track),
          at: x.added_at,
        }));
      default:
        return (await spotifyCall(t, '/me/playlists?limit=50')).items
          .filter(Boolean)
          .map((x: any) => ({ name: clean(x.name), url: link(x.external_urls?.spotify) }));
    }
  },
};
async function spotifyToken(form: Record<string, string>): Promise<Doc> {
  const r = await http(`${await origin('SPOTIFY_ACCOUNTS', 'https://accounts.spotify.com')}/api/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${await conf('SPOTIFY_CLIENT_ID')}:${await conf('SPOTIFY_CLIENT_SECRET')}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams(form).toString(),
  });
  if (r.status === 400 && r.body?.error === 'invalid_grant') throw new Expired();
  return read(r, 'Spotify');
}
export async function spotifyStart(uid: string): Promise<string> {
  const state = randomBytes(24).toString('base64url'),
    verifier = randomBytes(48).toString('base64url');
  await db.doc(`oauthStates/${state}`).set({ uid, verifier, expiresAt: new Date(Date.now() + 600_000) });
  const q = new URLSearchParams({
    client_id: await conf('SPOTIFY_CLIENT_ID'),
    response_type: 'code',
    redirect_uri: await conf('SPOTIFY_REDIRECT_URI'),
    scope: SPOTIFY_SCOPES,
    state,
    code_challenge_method: 'S256',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
  });
  return `${await origin('SPOTIFY_ACCOUNTS', 'https://accounts.spotify.com')}/authorize?${q}`;
}
export async function spotifyFinish(uid: string, code: string, state: string) {
  const ref = db.doc(`oauthStates/${/^[\w-]{32}$/.test(state) ? state : 'none'}`);
  // Read and delete together, so a state works once and only for the person who began.
  const s = await db.runTransaction(async (t) => {
    const d = (await t.get(ref)).data();
    if (d) t.delete(ref);
    return d;
  });
  if (!s || s.uid !== uid || s.expiresAt.toMillis() < Date.now())
    return fail(400, 'This connection attempt has expired. Start again.', 'state');
  const t = await spotifyToken({
    grant_type: 'authorization_code',
    code,
    redirect_uri: await conf('SPOTIFY_REDIRECT_URI'),
    code_verifier: s.verifier,
  }).catch((e) => {
    if (e instanceof Expired) fail(400, 'Spotify did not accept this connection. Start again.', 'state');
    throw e;
  });
  await saveConnection(
    uid,
    'spotify',
    { access: t.access_token, refresh: t.refresh_token, until: Date.now() + t.expires_in * 1000 },
    t.scope ?? '',
  );
}

// ---- Apple Music ----
let appleToken: { t: string; until: number; origins: string } | undefined;
/** Signed here with the private key. The browser gets only this short-lived token, limited to our own addresses. */
export async function appleDeveloperToken(origins: string[]): Promise<string> {
  const at = Math.floor(Date.now() / 1000),
    o = origins.join(' ');
  if (appleToken && appleToken.until > at + 600 && appleToken.origins === o) return appleToken.t;
  const b64 = (x: unknown) => Buffer.from(JSON.stringify(x)).toString('base64url');
  const head = `${b64({ alg: 'ES256', kid: await conf('APPLE_MUSIC_KEY_ID') })}.${b64({ iss: await conf('APPLE_TEAM_ID'), iat: at, exp: at + 43200, ...(o ? { origin: origins } : {}) })}`;
  const key = createPrivateKey(Buffer.from(await conf('APPLE_MUSIC_PRIVATE_KEY'), 'base64').toString());
  const t = `${head}.${sign('sha256', Buffer.from(head), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`;
  appleToken = { t, until: at + 43200, origins: o };
  return t;
}
const appleCall = async (t: Doc, path: string) =>
  read(
    await http(`${await origin('APPLE_MUSIC', 'https://api.music.apple.com')}/v1${path}`, {
      headers: { Authorization: `Bearer ${await appleDeveloperToken([])}`, 'Music-User-Token': t.access },
    }).then((r) => (r.status === 403 ? { ...r, status: 401 } : r)), // Apple answers 403 when a user token has ended
    'Apple Music',
  );
const song = (x: any): MusicItem => ({
  name: clean(x.attributes?.name),
  artist: clean(x.attributes?.artistName),
  album: clean(x.attributes?.albumName),
  genres: (x.attributes?.genreNames ?? []).filter((g: string) => g !== 'Music').slice(0, 4),
  url: link(x.attributes?.url),
});
const apple: Adapter = {
  configured: async () =>
    !!((await conf('APPLE_TEAM_ID')) && (await conf('APPLE_MUSIC_KEY_ID')) && (await conf('APPLE_MUSIC_PRIVATE_KEY'))),
  // Apple gives no name or email for the account, only the country of its shop.
  account: async (t) =>
    `Apple Music (${clean((await appleCall(t, '/me/storefront')).data?.[0]?.id, 4).toUpperCase() || 'account'})`,
  async stage(t, s) {
    const all = async (path: string, max: number) => {
      const out: any[] = [];
      for (let o = 0; o < max; o += 100) {
        const r = await appleCall(t, `${path}?limit=100&offset=${o}`);
        out.push(...(r.data ?? []));
        if (!r.next) break;
      }
      return out;
    };
    switch (s) {
      case 'recent':
        return (await appleCall(t, '/me/recent/played/tracks?types=songs,library-songs&limit=30')).data.map(song);
      case 'heavy':
        return (await appleCall(t, '/me/history/heavy-rotation')).data.map((x: any) => ({
          name: clean(x.attributes?.name),
          artist: clean(x.attributes?.artistName),
          url: link(x.attributes?.url),
        }));
      case 'artists':
        return (await all('/me/library/artists', 500)).map((x) => ({ name: clean(x.attributes?.name) }));
      case 'songs':
        return (await all('/me/library/songs', 1000)).map(song);
      default:
        return (await all('/me/library/playlists', 100)).map((x) => ({ name: clean(x.attributes?.name) }));
    }
  },
};
export const ADAPTERS: Record<MusicProvider, Adapter> = { spotify, apple };

// ---- connections ----
const cid = (uid: string, p: string) => `musicConnections/${uid}_${p}`;
export async function saveConnection(uid: string, p: MusicProvider, token: Doc, scope: string) {
  const name = await ADAPTERS[p].account(token).catch((e) => {
    if (e instanceof Expired)
      return fail(400, `${MUSIC_PROVIDERS[p].label} did not accept this connection. Start again.`, 'state');
    throw e;
  });
  await db.doc(cid(uid, p)).set({
    uid,
    provider: p,
    status: 'connected',
    account: name,
    scope,
    token: await lock(JSON.stringify(token), cid(uid, p)),
    stages: {},
    connectedAt: now(),
    lastSyncAt: null,
    error: null,
    consentAt: now(),
  });
}
async function tokenFor(c: Doc): Promise<Doc> {
  const path = cid(c.uid, c.provider);
  const t = JSON.parse(await unlock(c.token, path)) as Doc;
  if (c.provider !== 'spotify' || t.until > Date.now() + 60_000) return t;
  const r = await spotifyToken({ grant_type: 'refresh_token', refresh_token: t.refresh });
  const next = {
    access: r.access_token,
    refresh: r.refresh_token ?? t.refresh,
    until: Date.now() + r.expires_in * 1000,
  };
  await db.doc(path).update({ token: await lock(JSON.stringify(next), path) });
  return next;
}
/** Runs one real step and records exactly what came back. */
export async function syncStage(uid: string, p: MusicProvider, stage: string): Promise<Doc> {
  const ref = db.doc(cid(uid, p));
  const c = (await getDoc(ref.path)) ?? fail(404, 'This service is not connected.', 'not_connected');
  const at = now();
  try {
    const items = uniq((await ADAPTERS[p].stage(await tokenFor(c), stage)).filter((x) => x.name));
    await db.runTransaction(async (t) => {
      if (!(await t.get(ref)).exists) return; // disconnected while this was running: keep nothing
      t.set(db.doc(`musicData/${uid}_${p}_${stage}`), { uid, provider: p, stage, items: items.slice(0, 1000), at });
      t.update(ref, {
        [`stages.${stage}`]: { ok: true, count: items.length, at, error: null },
        status: 'connected',
        lastSyncAt: at,
        error: null,
      });
    });
    return { ok: true, count: items.length };
  } catch (e) {
    const ended = e instanceof Expired;
    const error = ended
      ? `${MUSIC_PROVIDERS[p].label} ended this connection. Connect again to carry on.`
      : (e as Error).message.slice(0, 200);
    if ((await ref.get()).exists)
      await ref.update({
        [`stages.${stage}`]: {
          ok: false,
          count: c.stages?.[stage]?.count ?? 0,
          at: c.stages?.[stage]?.at ?? null,
          error,
        },
        ...(ended ? { status: 'expired' } : {}),
        error,
      });
    return { ok: false, error, expired: ended };
  }
}
export async function dropData(uid: string, provider: string) {
  const w = db.bulkWriter();
  for (const d of (await db.collection('musicData').where('uid', '==', uid).where('provider', '==', provider).get())
    .docs)
    void w.delete(d.ref);
  void w.delete(db.doc(cid(uid, provider)));
  await w.close();
}
/** Spotify asks for data to be current, so connected accounts are refreshed daily, a few at a time. */
export async function refreshDue(): Promise<number> {
  const due = await rows(
    db
      .collection('musicConnections')
      .where('status', '==', 'connected')
      .where('lastSyncAt', '<=', new Date(Date.now() - 864e5).toISOString())
      .where('lastSyncAt', '>', '')
      .limit(10),
  );
  for (const c of due) {
    for (const s of MUSIC_PROVIDERS[c.provider as MusicProvider].stages)
      if ((await syncStage(c.uid, c.provider, s)).expired) {
        await notify(
          c.uid,
          {
            kind: 'system',
            title: `Connect ${MUSIC_PROVIDERS[c.provider as MusicProvider].label} again`,
            body: 'The connection has ended, so your music is no longer updating.',
            link: '/app/music',
          },
          `music_${c.id}_${now().slice(0, 7)}`,
        );
        break;
      }
    // A day on which every step failed still waits until tomorrow.
    await db
      .doc(`musicConnections/${c.id}`)
      .update({ lastSyncAt: now() })
      .catch(() => undefined);
  }
  return due.length;
}

// ---- imported history ----
const pack = (p: Play[]) => gzipSync(JSON.stringify(p));
const open = (b: Uint8Array) => JSON.parse(gunzipSync(b).toString()) as Play[];
export async function addPlays(
  uid: string,
  source: string,
  plays: Play[],
): Promise<{ added: number; repeated: number }> {
  const months = new Map<string, Play[]>();
  for (const p of plays) months.set(p.t.slice(0, 7), [...(months.get(p.t.slice(0, 7)) ?? []), p]);
  let added = 0;
  for (const [month, l] of months)
    added += await db.runTransaction(async (t) => {
      const ref = db.doc(`musicPlays/${uid}_${source}_${month}`);
      const had = (await t.get(ref)).data();
      const key = (p: Play) => `${p.t}|${p.a}|${p.n}`;
      const all = new Map((had ? open(had.data) : []).map((p) => [key(p), p]));
      const before = all.size;
      for (const p of l) all.set(key(p), p);
      const data = pack([...all.values()]);
      if (data.length > 1_000_000) fail(413, `There are too many plays in ${month} to store.`, 'too_large');
      t.set(ref, { uid, source, month, n: all.size, data, at: now() });
      return all.size - before;
    });
  return { added, repeated: plays.length - added };
}
export const playDocs = (uid: string) => db.collection('musicPlays').where('uid', '==', uid).get();
export async function allPlays(uid: string, sources?: string[]): Promise<Play[]> {
  return (await playDocs(uid)).docs.flatMap((d) =>
    !sources || sources.includes(d.data().source) ? open(d.data().data) : [],
  );
}

/** What Match may compare. Spotify's own data is left out because its rules forbid it. */
export async function listeningFor(uid: string, prefs: { service: boolean; history: boolean }, hidden: string[]) {
  const artists = new Map<string, number>(),
    tracks = new Map<string, number>(),
    albums = new Map<string, number>(),
    genres = new Map<string, number>();
  const add = (m: Map<string, number>, k: string | undefined, n = 1) => k && m.set(k, (m.get(k) ?? 0) + n);
  if (prefs.service)
    for (const d of await rows(db.collection('musicData').where('uid', '==', uid)))
      if (MUSIC_PROVIDERS[d.provider as MusicProvider]?.derive)
        for (const i of d.items as MusicItem[]) {
          if (d.stage === 'playlists') continue;
          const w = d.stage === 'recent' || d.stage === 'heavy' ? 5 : 1;
          if (d.stage === 'artists') add(artists, i.name, w);
          else {
            add(artists, i.artist, w);
            add(albums, d.stage === 'heavy' ? i.name : i.album, w);
            if (d.stage !== 'heavy') add(tracks, i.name, w);
          }
          i.genres?.forEach((g) => add(genres, g, w));
        }
  if (prefs.history)
    for (const p of await allPlays(uid)) {
      if (p.ms !== null && p.ms < 30_000) continue;
      if (p.a !== 'Artist not in the file') add(artists, p.a);
      add(tracks, p.n);
      add(genres, p.g);
    }
  const hide = new Set(hidden.map((x) => x.toLowerCase()));
  const top = (m: Map<string, number>, n: number) =>
    [...m]
      .filter(([k]) => !hide.has(k.toLowerCase()))
      .sort((a, b) => b[1] - a[1])
      .slice(0, n)
      .map(([k]) => k);
  const out = {
    artists: top(artists, 100),
    tracks: hide.size ? [] : top(tracks, 100),
    albums: hide.size ? [] : top(albums, 50),
    genres: top(genres, 12),
  };
  return out.artists.length ? out : undefined;
}
