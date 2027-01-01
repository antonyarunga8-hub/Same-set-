/** Talks to the running emulators over HTTP, exactly as the app does. Synthetic data only. */
export const PROJECT = 'demo-same-set';
export const API = `http://127.0.0.1:5101/${PROJECT}/europe-west1/api/api`;
const AUTH = 'http://127.0.0.1:9099';
const FS = `http://127.0.0.1:8180/v1/projects/${PROJECT}/databases/(default)/documents`;
const OWNER = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
export const PASSWORD = 'fixture-Passw0rd!';

export interface TestUser {
  uid: string;
  token: string;
  email: string;
  handle: string;
}
type Res = { status: number; body: any; type: string };
export async function call(u: TestUser | null, method: string, path: string, body?: unknown): Promise<Res> {
  const r = await fetch(API + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(u ? { Authorization: `Bearer ${u.token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await r.text();
  let j: any = text;
  try {
    j = JSON.parse(text);
  } catch {
    /* csv, images */
  }
  return { status: r.status, body: j, type: r.headers.get('content-type') ?? '' };
}
export async function ok(u: TestUser | null, method: string, path: string, body?: unknown) {
  const r = await call(u, method, path, body);
  if (r.status >= 300) throw new Error(`${method} ${path} -> ${r.status} ${JSON.stringify(r.body)}`);
  return r.body;
}
export async function signIn(email: string) {
  const r = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=x`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: PASSWORD, returnSecureToken: true }),
  });
  const j: any = await r.json();
  if (!j.idToken) throw new Error(JSON.stringify(j));
  return { uid: j.localId as string, token: j.idToken as string };
}
export async function createUser(
  handle: string,
  o: { verified?: boolean; register?: boolean; displayName?: string } = {},
): Promise<TestUser> {
  const email = `${handle}@example.test`;
  const r = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/projects/${PROJECT}/accounts`, {
    method: 'POST',
    headers: OWNER,
    body: JSON.stringify({ email, password: PASSWORD, emailVerified: o.verified ?? true }),
  });
  if (!r.ok) throw new Error(await r.text());
  const u: TestUser = { ...(await signIn(email)), email, handle };
  if (o.register !== false)
    await ok(u, 'POST', '/me/register', {
      handle,
      displayName: o.displayName ?? handle,
      isAdult: true,
      acceptTerms: true,
    });
  return u;
}
/** Direct database edit, as an attacker with database access or the bootstrap script would have. */
export async function patchDoc(path: string, fields: Record<string, unknown>) {
  const mask = Object.keys(fields)
    .map((k) => `updateMask.fieldPaths=${k}`)
    .join('&');
  const enc = (v: unknown): unknown =>
    Array.isArray(v)
      ? { arrayValue: { values: v.map(enc) } }
      : typeof v === 'boolean'
        ? { booleanValue: v }
        : typeof v === 'number'
          ? { integerValue: String(v) }
          : { stringValue: String(v) };
  const r = await fetch(`${FS}/${path}?${mask}`, {
    method: 'PATCH',
    headers: OWNER,
    body: JSON.stringify({ fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, enc(v)])) }),
  });
  if (!r.ok) throw new Error(await r.text());
}
const dec = (v: any): any =>
  'arrayValue' in v
    ? (v.arrayValue.values ?? []).map(dec)
    : 'mapValue' in v
      ? fields(v.mapValue.fields ?? {})
      : 'integerValue' in v
        ? Number(v.integerValue)
        : Object.values(v)[0];
const fields = (f: any): any => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, dec(v)]));
export async function readDoc(path: string): Promise<any> {
  const r = await fetch(`${FS}/${path}`, { headers: OWNER });
  return r.ok ? fields(((await r.json()) as any).fields ?? {}) : null;
}
export async function readAll(col: string, field: string, value: string): Promise<any[]> {
  const r = await fetch(`${FS}:runQuery`, {
    method: 'POST',
    headers: OWNER,
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: col }],
        where: { fieldFilter: { field: { fieldPath: field }, op: 'EQUAL', value: { stringValue: value } } },
      },
    }),
  });
  return ((await r.json()) as any[]).filter((x) => x.document).map((x) => fields(x.document.fields));
}
export const grant = (u: TestUser, ...roles: string[]) => patchDoc(`users/${u.uid}`, { staffRoles: roles });
export async function reset() {
  await fetch(`http://127.0.0.1:8180/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, {
    method: 'DELETE',
    headers: OWNER,
  });
  await fetch(`${AUTH}/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE', headers: OWNER });
}
export async function until<T>(f: () => Promise<T | null | undefined | false>, ms = 45_000): Promise<T> {
  const end = Date.now() + ms;
  for (;;) {
    const v = await f();
    if (v) return v;
    if (Date.now() > end) throw new Error('Timed out waiting');
    await new Promise((r) => setTimeout(r, 300));
  }
}
export const ink: [number, number][][] = [
  Array.from({ length: 60 }, (_, i) => [40 + i * 8, Math.round(120 + Math.sin(i / 3) * 60 * (1 - i / 90))]),
  Array.from({ length: 20 }, (_, i) => [120 + i * 18, 190 - i]),
];
export const day = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

export async function makeArtist(u: TestUser, reviewer: TestUser, name: string, slug: string): Promise<string> {
  const a = await ok(u, 'POST', '/artists/apply', {
    name,
    slug,
    bio: 'Synthetic act used only to test Same Set.',
    genres: ['Alternative R&B', 'Soul'],
    links: ['https://example.com/'],
    evidence: 'Synthetic evidence for an isolated test environment.',
    contactEmail: u.email,
  });
  return (await ok(reviewer, 'POST', `/staff/applications/${a.id}/approve`, { note: 'Test fixture approval' }))
    .artistId;
}
export async function station(
  artist: TestUser,
  aid: string,
  o: {
    title?: string;
    date?: string;
    limit?: number;
    remote?: boolean;
    edition?: string;
    tour?: string;
    city?: string;
    venue?: string;
  } = {},
) {
  const ev = await ok(artist, 'POST', `/studio/${aid}/events`, {
    title: o.title ?? 'Test Night',
    tour: o.tour ?? '',
    venueName: o.venue ?? 'Test Hall',
    city: o.city ?? 'Testville',
    country: 'Testland',
    date: o.date ?? day(0),
  });
  const ed = await ok(artist, 'POST', `/studio/${aid}/editions`, {
    name: o.edition ?? 'Opening night',
    eventId: ev.id,
    limit: o.limit ?? 50,
    remoteAllowed: o.remote ?? false,
  });
  const s = await ok(artist, 'POST', `/studio/${aid}/sessions`, { editionId: ed.id, station: 'Merch table' });
  return { eventId: ev.id as string, editionId: ed.id as string, sessionId: s.id as string };
}
export async function joinAndSign(fan: TestUser, signer: TestUser, aid: string, sessionId: string, signature = ink) {
  const { qr } = await ok(signer, 'GET', `/studio/${aid}/sessions/${sessionId}`);
  const j = await ok(fan, 'POST', `/sign/${sessionId}/join`, { token: qr.token });
  return ok(signer, 'POST', `/studio/${aid}/requests/${j.id}/issue`, { signature, code: j.code });
}
