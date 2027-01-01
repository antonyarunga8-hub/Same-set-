import { createHash, randomBytes } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { FieldValue, type DocumentSnapshot, type Query } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import type { z } from 'zod';
import {
  DEFAULT_SETTINGS,
  staffPermissions,
  type ArtistPermission,
  type Settings,
  type StaffPermission,
  type Trigger,
} from '@same-set/core';
import { APP_CHECK, auth, db, EMULATED, STAFF_MFA } from './env';

export type Doc = Record<string, any>;
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code = 'error',
  ) {
    super(message);
  }
}
export const fail = (status: number, message: string, code?: string): never => {
  throw new HttpError(status, message, code);
};
export const now = () => new Date().toISOString();
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const code = (n: number) => {
  let o = '';
  while (o.length < n) for (const b of randomBytes(n)) if (b < 248 && o.length < n) o += ALPHA[b % 31];
  return o;
};
export const newId = () => db.collection('_').doc().id;
export const pairId = (a: string, b: string) => [a, b].sort().join('_');
export const row = (d: DocumentSnapshot): Doc => ({ ...d.data(), id: d.id });
export const rows = async (q: Query) => (await q.get()).docs.map(row);
export async function getDoc(path: string): Promise<Doc | null> {
  const d = await db.doc(path).get();
  return d.exists ? row(d) : null;
}
export async function must(path: string, what = 'That record'): Promise<Doc> {
  return (await getDoc(path)) ?? fail(404, `${what} was not found.`, 'not_found');
}
export async function getMany(col: string, ids: string[]): Promise<Map<string, Doc>> {
  const u = [...new Set(ids.filter(Boolean))];
  return u.length
    ? new Map(
        (await db.getAll(...u.map((i) => db.doc(`${col}/${i}`)))).filter((d) => d.exists).map((d) => [d.id, row(d)]),
      )
    : new Map();
}
export function parse<S extends z.ZodType>(schema: S, v: unknown): z.output<S> {
  const r = schema.safeParse(v);
  if (!r.success) {
    const i = r.error.issues[0]!;
    return fail(400, `${i.path.join('.') || 'Request'}: ${i.message}`, 'invalid');
  }
  return r.data;
}
/** IDs from the URL become document paths, so slashes and dots never get through. */
export const pid = (req: Request, k = 'id'): string => {
  const v = String(req.params[k] ?? '');
  return /^[A-Za-z0-9_-]{1,120}$/.test(v) ? v : fail(400, 'Invalid identifier.', 'invalid');
};

export interface Ctx {
  uid: string;
  token: DecodedIdToken;
  user: Doc;
  settings: Settings;
  staff: Set<StaffPermission>;
}
declare global {
  namespace Express {
    interface Request {
      ctx?: Ctx;
      token?: DecodedIdToken;
    }
  }
}

export async function appCheck(req: Request, _res: Response, next: NextFunction) {
  if (APP_CHECK && !/^\/(health|verify|public)/.test(req.path)) {
    const { getAppCheck } = await import('firebase-admin/app-check');
    try {
      await getAppCheck().verifyToken(String(req.headers['x-firebase-appcheck'] ?? ''));
    } catch {
      fail(401, 'This app could not be verified. Reload and try again.', 'app_check');
    }
  }
  next();
}
export async function identify(req: Request, _res: Response, next: NextFunction) {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization ?? '');
  if (m) {
    try {
      req.token = await auth.verifyIdToken(m[1]!, true);
    } catch {
      fail(401, 'Your session has ended. Sign in again.', 'unauthenticated');
    }
    const user = await getDoc(`users/${req.token!.uid}`);
    if (user) {
      if (user.status === 'suspended') fail(403, 'This account is suspended. Contact support to appeal.', 'suspended');
      req.ctx = {
        uid: req.token!.uid,
        token: req.token!,
        user,
        settings: { ...DEFAULT_SETTINGS, ...user.settings },
        staff: staffPermissions(user.staffRoles),
      };
    }
  }
  next();
}
export const me = (req: Request): Ctx =>
  req.ctx ??
  (req.token
    ? fail(403, 'Finish setting up your profile first.', 'no_profile')
    : fail(401, 'Sign in to continue.', 'unauthenticated'));
export const meVerified = (req: Request): Ctx => {
  const c = me(req);
  return c.token.email_verified ? c : fail(403, 'Confirm your email address first.', 'email_unverified');
};
export function staff(req: Request, p: StaffPermission): Ctx {
  const c = me(req);
  if (!c.staff.has(p)) fail(403, 'Your role does not include this action.', 'forbidden');
  if (STAFF_MFA && !c.token.firebase?.sign_in_second_factor)
    fail(403, 'Staff tools need two-step verification. Turn it on in Settings, then sign in again.', 'mfa_required');
  return c;
}
/** The artist's owner holds every permission; team members hold only what they were granted. */
export async function artistAccess(
  req: Request,
  artistId: string,
  p?: ArtistPermission,
): Promise<{ ctx: Ctx; artist: Doc; owner: boolean; permissions: string[] }> {
  const ctx = meVerified(req);
  const artist = await must(`artists/${artistId}`, 'That artist');
  const owner = artist.ownerUid === ctx.uid;
  const member = owner ? null : await getDoc(`artists/${artistId}/team/${ctx.uid}`);
  const permissions: string[] = member?.permissions ?? [];
  if (!owner && !member) fail(403, "You are not on this artist's team.", 'forbidden');
  if (!artist.verified) fail(403, 'This artist is not verified.', 'forbidden');
  if (p && !owner && !permissions.includes(p)) fail(403, 'The artist has not given you this permission.', 'forbidden');
  return { ctx, artist, owner, permissions };
}

/** Fixed-window limit shared by all function instances. */
export async function limit(key: string, max: number, seconds: number) {
  const w = Math.floor(Date.now() / 1000 / seconds);
  const ref = db.doc(`rateLimits/${createHash('sha256').update(`${key}:${w}`).digest('hex').slice(0, 40)}`);
  const n = await db.runTransaction(async (t) => {
    const c = ((await t.get(ref)).data()?.n ?? 0) + 1;
    if (c <= max) t.set(ref, { n: c, expiresAt: new Date((w + 2) * seconds * 1000) });
    return c;
  });
  if (n > max) fail(429, 'That is a lot in a short time. Wait a little and try again.', 'rate_limited');
}
export const audit = (actor: string, action: string, target: string, details: Doc = {}) =>
  db.collection('auditEvents').add({ actor, action, target, details, at: now() });
/** Durable: the event is stored first, then a Firestore trigger runs the automations. */
export const emit = (type: Trigger, payload: Doc) =>
  db.collection('outbox').add({ type, payload, status: 'pending', at: now() });

export async function notify(
  uid: string,
  n: {
    kind: 'autographs' | 'social' | 'events' | 'system';
    title: string;
    body: string;
    link: string;
    promotional?: boolean;
  },
  dedupe?: string,
): Promise<boolean> {
  const u = await getDoc(`users/${uid}`);
  if (!u || u.status !== 'active') return false;
  const s: Settings = { ...DEFAULT_SETTINGS, ...u.settings };
  if (n.promotional && !s.consent.marketing) return false;
  if (n.kind !== 'system' && !s.notify[n.kind]) return false;
  const { promotional: _, ...data } = n;
  const ref = dedupe ? db.doc(`notifications/${dedupe}`) : db.collection('notifications').doc();
  try {
    await ref.create({ uid, ...data, read: false, at: now() });
  } catch (e: any) {
    if (e.code === 6) return false;
    throw e;
  }
  const tokens: string[] = u.pushTokens ?? [];
  if (tokens.length && !EMULATED) {
    try {
      const { getMessaging } = await import('firebase-admin/messaging');
      const r = await getMessaging().sendEachForMulticast({
        tokens,
        data: { title: n.title, body: n.body, link: n.link },
      });
      const dead = tokens.filter(
        (_t, i) => r.responses[i]?.error?.code === 'messaging/registration-token-not-registered',
      );
      if (dead.length) await db.doc(`users/${uid}`).update({ pushTokens: FieldValue.arrayRemove(...dead) });
    } catch (e) {
      logger.warn('push failed', { uid, error: String(e) });
    }
  }
  return true;
}
export const blocked = async (a: string, b: string) =>
  (await db.getAll(db.doc(`blocks/${a}_${b}`), db.doc(`blocks/${b}_${a}`))).some((d) => d.exists);
export const connected = async (a: string, b: string) =>
  (await getDoc(`connections/${pairId(a, b)}`))?.status === 'accepted';
export async function canSeeProfile(viewer: string | undefined, uid: string, visibility: string): Promise<boolean> {
  if (viewer === uid) return true;
  if (viewer && (await blocked(viewer, uid))) return false;
  if (visibility === 'public') return true;
  return visibility === 'connections' && !!viewer && (await connected(viewer, uid));
}
export const person = (p: Doc | undefined, uid = '') => ({
  uid: p?.id ?? uid,
  handle: p?.handle ?? null,
  displayName: p?.displayName ?? 'Former member',
  photoId: p?.photoId ?? null,
});
export const people = async (ids: string[]) => {
  const m = await getMany('profiles', ids);
  return (u: string) => person(m.get(u), u);
};
