import { Router, type Request } from 'express';
import type { Query } from 'firebase-admin/firestore';
import { z } from 'zod';
import {
  AI_ROLES,
  AI_ROLE_IDS,
  conditionsMet,
  DEFAULT_AUTOMATIONS,
  resourcePatchSchema,
  resourceSchema,
  RESOURCES,
  searchKey,
  searchTokens,
  staffRolesSchema,
  toCsv,
  type Resource,
} from '@same-set/core';
import { buildCalendar, toIcs } from '@same-set/core/calendar';
import { ai, aiConfigured } from '../ai';
import { retryRun, reindex, tick } from '../engine';
import { auth, db, env } from '../env';
import {
  audit,
  emit,
  fail,
  getDoc,
  getMany,
  limit,
  must,
  newId,
  notify,
  now,
  parse,
  people,
  pid,
  row,
  rows,
  staff,
  type Ctx,
  type Doc,
} from '../lib';
import { changeAutograph } from './artists';
import { checkSeal } from '../signing';

export const admin = Router();
const PAGE = 25;
const res_ = (req: Request): Resource => {
  const k = String(req.params.res);
  return Object.hasOwn(RESOURCES, k) ? RESOURCES[k]! : fail(404, 'Unknown section.');
};
function gate(req: Request, r: Resource, next: Doc, cur: Doc | null) {
  for (const g of r.gates ?? [])
    if (next[g.field] !== undefined && next[g.field] !== cur?.[g.field] && g.values.includes(next[g.field]))
      staff(req, g.permission);
}
/** Anything already approved goes back to a person if its wording changes. */
function unapprove(r: Resource, patch: Doc, cur: Doc, c: Ctx) {
  for (const g of r.gates ?? [])
    if (
      g.values.includes(cur[g.field]) &&
      !c.staff.has(g.permission) &&
      Object.keys(patch).some((k) => k !== g.field && JSON.stringify(patch[k]) !== JSON.stringify(cur[k]))
    )
      fail(403, 'This was approved. Ask an approver to change it, or to move it back to draft.', 'approved_locked');
}
async function checks(r: Resource, d: Doc, id: string) {
  if (r.key === 'content') {
    if (
      (await rows(db.collection('content').where('slug', '==', d.slug).limit(2))).some(
        (x) => x.id !== id && !x.archived,
      )
    )
      fail(409, 'Another entry uses that slug.', 'slug_taken');
    if (d.status === 'scheduled' && !d.publishAt) fail(400, 'Choose when to publish.');
  }
  if (r.key === 'events' && d.artistId && !(await getDoc(`artists/${d.artistId}`))) fail(400, 'No artist has that ID.');
  if (r.key === 'campaigns' && d.startDate && d.endDate && d.endDate < d.startDate)
    fail(400, 'The end date is before the start date.');
}
async function effects(r: Resource, id: string, n: Doc, o: Doc | null) {
  const to = (f: string, v: string) => n[f] === v && o?.[f] !== v;
  if (r.key === 'events') {
    if (to('status', 'published'))
      await emit('event.published', { eventId: id, title: n.title, date: n.date, city: n.city, source: n.source });
    if (to('status', 'completed')) await emit('event.completed', { eventId: id, title: n.title });
  }
  if (r.key === 'content' && to('status', 'approved'))
    await emit('content.approved', { contentId: id, title: n.title, publishAt: n.publishAt });
  if (r.key === 'tickets' && n.reply && n.reply !== o?.reply && n.requesterUid)
    await notify(n.requesterUid, { kind: 'system', title: 'Support replied', body: n.subject, link: '/app/support' });
  if (
    r.key === 'calendar' &&
    n.target &&
    n.actual != null &&
    n.actual >= n.target &&
    !(o?.actual != null && o.target && o.actual >= o.target)
  )
    await emit('calendar.kpi_reached', { topic: n.topic, platform: n.platform, actual: n.actual, target: n.target });
}
const strip = ({ tokens: _, ...x }: Doc) => x;

admin.get('/staff/r/:res', async (req, res) => {
  const r = res_(req);
  const c = staff(req, r.read);
  const order = r.orderBy ?? 'updatedAt',
    asc = !!r.orderBy;
  let q: Query = db.collection(r.collection).where('archived', '==', req.query.archived === '1');
  for (const f of r.fields)
    if (f.filter && typeof req.query[f.name] === 'string' && req.query[f.name] !== '') {
      q = q.where(f.name, '==', f.type === 'number' ? Number(req.query[f.name]) : req.query[f.name]);
      break;
    }
  const s = searchKey(String(req.query.q ?? ''));
  if (s) q = q.where('tokens', 'array-contains', s);
  const dir = req.query.dir === 'asc' || (req.query.dir !== 'desc' && asc) ? 'asc' : 'desc';
  q = q.orderBy(order, dir).orderBy('__name__', dir);
  if (req.query.format === 'csv' || req.query.format === 'ics') {
    staff(req, r.export);
    const l = await rows(q.limit(10000));
    await audit(c.uid, `${r.key}.export`, r.collection, { rows: l.length });
    if (req.query.format === 'ics' && r.key === 'calendar')
      res
        .type('text/calendar')
        .attachment('calendar.ics')
        .send(toIcs(l as never));
    else
      res
        .type('text/csv')
        .attachment(`${r.key}.csv`)
        .send(toCsv(l, ['id', ...r.fields.map((f) => f.name), 'createdAt', 'updatedAt']));
    return;
  }
  const [a, b] = String(req.query.after ?? '').split('~');
  if (a && b) q = q.startAfter(a, b);
  const l = await rows(q.limit(PAGE + 1)),
    page = l.slice(0, PAGE),
    last = page.at(-1);
  res.json({ items: page.map(strip), next: l.length > PAGE ? `${last![order]}~${last!.id}` : null });
});
admin.post('/staff/r/:res', async (req, res) => {
  const r = res_(req);
  const c = staff(req, r.write);
  const b = parse(resourceSchema(r.key), req.body) as Doc;
  gate(req, r, b, null);
  const id = newId();
  await checks(r, b, id);
  await db
    .doc(`${r.collection}/${id}`)
    .set({
      ...b,
      tokens: searchTokens(b[r.titleField], b.organisation, b.artistName, b.city, b.campaign),
      archived: false,
      createdAt: now(),
      updatedAt: now(),
      createdBy: c.uid,
      updatedBy: c.uid,
      ...(b.status === 'published' && r.key === 'content' ? { publishedAt: now() } : {}),
    });
  await audit(c.uid, `${r.key}.create`, `${r.collection}/${id}`);
  await effects(r, id, b, null);
  res.status(201).json({ id });
});
admin.get('/staff/r/:res/:id', async (req, res) => {
  const r = res_(req);
  staff(req, r.read);
  const d = await must(`${r.collection}/${pid(req)}`);
  const h = (await db.collection(`${r.collection}/${d.id}/history`).orderBy('at', 'desc').limit(50).get()).docs.map(
    row,
  );
  const who = await people(h.map((x) => x.by));
  res.json({ ...strip(d), history: h.map((x) => ({ ...x, by: who(x.by).displayName })) });
});
admin.patch('/staff/r/:res/:id', async (req, res) => {
  const r = res_(req);
  const c = staff(req, r.write);
  const { archived, ...body } = (req.body ?? {}) as Doc;
  const patch = parse(resourcePatchSchema(r.key), body) as Doc;
  const ref = db.doc(`${r.collection}/${pid(req)}`);
  const cur = await must(ref.path);
  gate(req, r, patch, cur);
  unapprove(r, patch, cur, c);
  const next = { ...cur, ...patch };
  await checks(r, next, cur.id);
  const diff = Object.keys(patch).filter((k) => JSON.stringify(patch[k]) !== JSON.stringify(cur[k]));
  const b = db.batch();
  b.update(ref, {
    ...patch,
    ...(typeof archived === 'boolean' ? { archived } : {}),
    ...(patch.assignee === '' ? { assigneeUid: null } : {}),
    ...(r.key === 'content' && next.status === 'published' && cur.status !== 'published' ? { publishedAt: now() } : {}),
    tokens: searchTokens(next[r.titleField], next.organisation, next.artistName, next.city, next.campaign),
    updatedAt: now(),
    updatedBy: c.uid,
  });
  if (diff.length || typeof archived === 'boolean')
    b.create(ref.collection('history').doc(), {
      kind: 'change',
      by: c.uid,
      at: now(),
      before: Object.fromEntries(diff.map((k) => [k, cur[k] ?? null])),
      after: Object.fromEntries(diff.map((k) => [k, patch[k]])),
      ...(typeof archived === 'boolean' ? { note: archived ? 'Archived' : 'Restored' } : {}),
    });
  await b.commit();
  await audit(c.uid, `${r.key}.update`, ref.path, { fields: diff });
  await effects(r, cur.id, next, cur);
  res.json({ ok: true });
});
admin.post('/staff/r/:res/:id/note', async (req, res) => {
  const r = res_(req);
  const c = staff(req, r.write);
  const d = await must(`${r.collection}/${pid(req)}`);
  const b = parse(
    z.object({
      channel: z.enum(['note', 'call', 'email', 'meeting', 'message']),
      note: z.string().trim().min(1).max(4000),
    }),
    req.body,
  );
  await db.collection(`${r.collection}/${d.id}/history`).add({ kind: 'note', by: c.uid, at: now(), ...b });
  res.status(201).json({ ok: true });
});
admin.post('/staff/r/content/:id/restore/:version', async (req, res) => {
  const c = staff(req, 'content.edit');
  const ref = db.doc(`content/${pid(req)}`);
  const cur = await must(ref.path);
  const v = await must(`${ref.path}/history/${pid(req, 'version')}`);
  if (!v.before) fail(400, 'That entry has no earlier version.');
  const { status: _, slug: __, ...text } = v.before;
  unapprove(RESOURCES.content!, text, cur, c);
  await ref.update({ ...text, updatedAt: now(), updatedBy: c.uid });
  await ref
    .collection('history')
    .add({
      kind: 'change',
      by: c.uid,
      at: now(),
      note: 'Restored an earlier version',
      before: Object.fromEntries(Object.keys(text).map((k) => [k, cur[k] ?? null])),
      after: text,
    });
  await audit(c.uid, 'content.restore', ref.path);
  res.json({ ok: true });
});

admin.post('/staff/calendar/install', async (req, res) => {
  const c = staff(req, 'campaigns.manage');
  let n = 0;
  for (const { id, ...e } of buildCalendar())
    try {
      await db
        .doc(`calendar/${id}`)
        .create({
          ...e,
          tokens: searchTokens(e.topic, e.campaign),
          archived: false,
          createdAt: now(),
          updatedAt: now(),
          createdBy: c.uid,
          updatedBy: c.uid,
        });
      n++;
    } catch (e2: any) {
      if (e2.code !== 6) throw e2;
    }
  await audit(c.uid, 'calendar.install', 'calendar', { added: n });
  res.json({ added: n });
});
admin.post('/staff/automations/install', async (req, res) => {
  const c = staff(req, 'automations.manage');
  let n = 0;
  for (const { id, ...a } of DEFAULT_AUTOMATIONS)
    try {
      await db
        .doc(`automations/${id}`)
        .create({
          ...a,
          enabled: true,
          tokens: searchTokens(a.name),
          archived: false,
          createdAt: now(),
          updatedAt: now(),
          createdBy: c.uid,
          updatedBy: c.uid,
        });
      n++;
    } catch (e: any) {
      if (e.code !== 6) throw e;
    }
  await audit(c.uid, 'automations.install', 'automations', { added: n });
  res.json({ added: n });
});
admin.get('/staff/automations/runs', async (req, res) => {
  staff(req, 'automations.manage');
  res.json(await rows(db.collection('automationRuns').orderBy('updatedAt', 'desc').limit(100)));
});
admin.post('/staff/automations/runs/:id/retry', async (req, res) => {
  const c = staff(req, 'automations.manage');
  await retryRun(pid(req), true);
  await audit(c.uid, 'automations.retry', `automationRuns/${pid(req)}`);
  res.json(await must(`automationRuns/${pid(req)}`));
});
admin.post('/staff/automations/tick', async (req, res) => {
  staff(req, 'automations.manage');
  res.json(await tick());
});
admin.post('/staff/automations/test', (req, res) => {
  staff(req, 'automations.manage');
  const b = req.body as Doc;
  res.json({
    matches: conditionsMet(
      parse(resourcePatchSchema('automations'), { conditions: b.conditions }).conditions as never,
      (b.payload ?? {}) as Doc,
    ),
  });
});

admin.get('/staff/applications', async (req, res) => {
  staff(req, 'artists.verify');
  const l = await rows(
    db
      .collection('artistApplications')
      .where('status', '==', req.query.status === 'decided' ? 'approved' : 'pending')
      .limit(100),
  );
  const who = await people(l.map((x) => x.uid));
  const arts = await getMany(
    'artists',
    l.map((x) => x.artistId),
  );
  res.json(l.map((x) => ({ ...x, person: who(x.uid), live: arts.get(x.artistId)?.verified ?? false })));
});
admin.post('/staff/applications/:id/:decision', async (req, res) => {
  const c = staff(req, 'artists.verify');
  const d = parse(z.enum(['approve', 'reject']), req.params.decision);
  const { note } = parse(
    z.object({ note: z.string().trim().min(5, 'Record how you checked this').max(1000) }),
    req.body,
  );
  const ref = db.doc(`artistApplications/${pid(req)}`);
  const aid = newId();
  const a = await db.runTransaction(async (t) => {
    const x = (await t.get(ref)).data();
    if (x?.status !== 'pending') return fail(409, 'This application was already decided.');
    if (x.uid === c.uid) fail(403, 'Someone else must review your own application.', 'forbidden');
    if (d === 'approve') {
      if (!(await t.get(db.collection('artists').where('slug', '==', x.slug).limit(1))).empty)
        fail(409, 'That artist address is taken.');
      t.set(db.doc(`artists/${aid}`), {
        name: x.name,
        slug: x.slug,
        bio: x.bio,
        genres: x.genres,
        links: x.links,
        discography: [],
        photoId: null,
        galleryIds: [],
        ownerUid: x.uid,
        verified: true,
        verifiedAt: now(),
        tokens: searchTokens(x.name),
        createdAt: now(),
      });
    }
    t.update(ref, {
      status: d === 'approve' ? 'approved' : 'rejected',
      decidedBy: c.uid,
      decidedAt: now(),
      reviewNote: note,
      ...(d === 'reject' ? { reason: note } : { artistId: aid }),
    });
    return x;
  });
  await audit(c.uid, `artist.${d}`, `artistApplications/${ref.id}`, { note });
  if (d === 'approve') await emit('artist.approved', { subjectUid: a.uid, artistId: aid, name: a.name });
  else
    await notify(a.uid, {
      kind: 'system',
      title: 'Artist application not approved',
      body: note.slice(0, 200),
      link: '/studio/apply',
    });
  res.json({ ok: true, artistId: d === 'approve' ? aid : null });
});
admin.post('/staff/artists/:id/verification', async (req, res) => {
  const c = staff(req, 'artists.verify');
  const b = parse(z.object({ verified: z.boolean(), note: z.string().trim().min(5).max(500) }), req.body);
  const a = await must(`artists/${pid(req)}`);
  await db.doc(`artists/${a.id}`).update({ verified: b.verified });
  await audit(c.uid, b.verified ? 'artist.reinstate' : 'artist.suspend', `artists/${a.id}`, { note: b.note });
  res.json({ ok: true });
});

admin.get('/staff/users', async (req, res) => {
  staff(req, 'users.read');
  const s = searchKey(String(req.query.q ?? ''));
  let q: Query = db.collection('users');
  if (req.query.staff === '1') q = q.where('staffRoles', '!=', []);
  else if (s) q = q.where('tokens', 'array-contains', s);
  const l = await rows(q.limit(50));
  const who = await people(l.map((x) => x.id));
  res.json(
    l.map((u) => ({
      ...who(u.id),
      email: u.email,
      status: u.status,
      staffRoles: u.staffRoles ?? [],
      createdAt: u.createdAt,
    })),
  );
});
admin.post('/staff/users/:id/status', async (req, res) => {
  const c = staff(req, 'users.manage');
  const b = parse(
    z.object({ status: z.enum(['active', 'suspended']), note: z.string().trim().min(5).max(500) }),
    req.body,
  );
  await suspend(c, pid(req), b.status, b.note);
  res.json({ ok: true });
});
async function suspend(c: Ctx, uid: string, status: string, note: string) {
  const u = await must(`users/${uid}`, 'That person');
  if (uid === c.uid) fail(400, 'You cannot change your own status.');
  if ((u.staffRoles ?? []).length && !c.staff.has('roles.manage'))
    fail(403, 'Only a Super Administrator can suspend staff.', 'forbidden');
  await db.doc(`users/${uid}`).update({ status });
  if (status === 'suspended') await auth.revokeRefreshTokens(uid);
  await reindex(uid);
  await audit(c.uid, `user.${status}`, `users/${uid}`, { note });
}
admin.put('/staff/users/:id/roles', async (req, res) => {
  const c = staff(req, 'roles.manage');
  const { roles } = parse(staffRolesSchema, req.body);
  const uid = pid(req);
  if (uid === c.uid) fail(400, 'Ask another Super Administrator to change your roles.');
  const u = await must(`users/${uid}`, 'That person');
  await db.doc(`users/${uid}`).update({ staffRoles: roles });
  await audit(c.uid, 'user.roles', `users/${uid}`, { before: u.staffRoles, after: roles });
  res.json({ ok: true });
});

admin.get('/staff/reports', async (req, res) => {
  staff(req, 'moderation.act');
  const l = (
    await rows(
      db
        .collection('reports')
        .where('status', '==', req.query.status === 'closed' ? 'closed' : 'open')
        .limit(100),
    )
  ).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  res.json(
    await Promise.all(
      l.map(async ({ reporterUid: _, ...r }) => {
        const path = target(r);
        const t = path ? await getDoc(path) : null;
        const uid =
          r.targetType === 'user'
            ? r.targetId
            : (t?.authorUid ?? t?.from ?? t?.recipientUid ?? t?.ownerUid ?? t?.createdBy ?? null);
        return {
          ...r,
          excerpt: t?.body ?? t?.title ?? t?.displayName ?? t?.name ?? t?.eventTitle ?? null,
          subject: uid ? (await people([uid]))(uid) : null,
        };
      }),
    ),
  );
});
function target(r: Doc): string | null {
  const p = String(r.targetId);
  if (!/^[\w-]+(\/[\w-]+)?$/.test(p)) return null;
  const [a, b] = p.split('/');
  switch (r.targetType) {
    case 'user':
      return `profiles/${a}`;
    case 'post':
      return `posts/${a}`;
    case 'comment':
      return b ? `posts/${a}/comments/${b}` : null;
    case 'message':
      return b ? `conversations/${a}/messages/${b}` : null;
    case 'event':
      return `events/${a}`;
    case 'autograph':
      return `autographs/${a}`;
    case 'artist':
      return `artists/${a}`;
    default:
      return null;
  }
}
admin.post('/staff/reports/:id/resolve', async (req, res) => {
  const c = staff(req, 'moderation.act');
  const b = parse(
    z.object({ action: z.enum(['dismiss', 'remove', 'warn', 'suspend']), note: z.string().trim().min(5).max(500) }),
    req.body,
  );
  const r = await must(`reports/${pid(req)}`);
  if (r.status !== 'open') fail(409, 'This report is already closed.');
  const path = target(r);
  const t = path ? await getDoc(path) : null;
  const uid = r.targetType === 'user' ? r.targetId : (t?.authorUid ?? t?.from ?? t?.createdBy);
  if (b.action === 'remove') {
    if (!t || !['post', 'comment', 'message', 'event'].includes(r.targetType))
      fail(400, 'This kind of report has nothing to remove.');
    await db
      .doc(path!)
      .update(
        r.targetType === 'event'
          ? { status: 'rejected' }
          : r.targetType === 'message'
            ? { body: '', removed: true }
            : { removed: true },
      );
  }
  if (b.action === 'warn' || b.action === 'suspend') {
    if (!uid) fail(400, 'No account is linked to this report.');
    if (b.action === 'suspend') await suspend(c, uid, 'suspended', b.note);
    else
      await notify(uid, { kind: 'system', title: 'A reminder about our community rules', body: b.note, link: '/help' });
  }
  await db
    .doc(`reports/${r.id}`)
    .update({ status: 'closed', outcome: b.action, outcomeNote: b.note, closedBy: c.uid, closedAt: now() });
  await audit(c.uid, `moderation.${b.action}`, `reports/${r.id}`, { note: b.note });
  res.json({ ok: true });
});

admin.get('/staff/autographs', async (req, res) => {
  staff(req, 'autographs.oversee');
  const l = await rows(db.collection('autographs').orderBy('issuedAt', 'desc').limit(100));
  res.json(
    await Promise.all(
      l.map(async (a) => ({
        id: a.id,
        artistName: a.artistName,
        eventTitle: a.eventTitle,
        editionName: a.editionName,
        editionNumber: a.editionNumber,
        authenticity: a.authenticity,
        method: a.method,
        issuedAt: a.issuedAt,
        status: a.status,
        intact: await checkSeal(a),
      })),
    ),
  );
});
admin.post('/staff/autographs/:id/:action', async (req, res) => {
  const c = staff(req, 'autographs.oversee');
  await changeAutograph(
    await must(`autographs/${pid(req)}`),
    c.uid,
    parse(z.enum(['revoke', 'correct']), req.params.action),
    req.body,
    'platform',
  );
  res.json({ ok: true });
});
admin.get('/staff/media', async (req, res) => {
  staff(req, 'media.manage');
  res.json(
    (await rows(db.collection('media').where('purpose', '==', 'cms').limit(200)))
      .map(({ path: _, ...m }) => m)
      .sort((a: Doc, b: Doc) => b.createdAt.localeCompare(a.createdAt)),
  );
});
admin.get('/staff/audit', async (req, res) => {
  staff(req, 'audit.read');
  let q: Query = db.collection('auditEvents').orderBy('at', 'desc');
  if (typeof req.query.before === 'string' && req.query.before) q = q.startAfter(req.query.before);
  const l = await rows(q.limit(50));
  const who = await people(l.map((x) => x.actor).filter((a) => /^[\w-]+$/.test(a)));
  res.json(
    l.map((x) => ({
      ...x,
      actorName: ['scheduler', 'self', 'automation', 'bootstrap'].includes(x.actor)
        ? x.actor
        : who(x.actor).displayName,
    })),
  );
});

/** Counted from stored records at request time. There are no stored or estimated figures. */
async function analytics() {
  const n = async (q: Query) => (await q.count().get()).data().count;
  const C = (x: string) => db.collection(x);
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const day = (i: number) => new Date(Date.now() - i * 864e5).toISOString().slice(0, 10);
  const recent = await rows(
    C('users')
      .where('createdAt', '>=', `${day(29)}T00:00:00Z`)
      .select('createdAt')
      .limit(20000),
  );
  const per: Record<string, number> = {};
  for (const u of recent) {
    const d = u.createdAt.slice(0, 10);
    per[d] = (per[d] ?? 0) + 1;
  }
  const keys = {
    fans: C('users'),
    newFans30d: C('users').where('createdAt', '>=', since),
    discoverable: C('matchIndex').where('discoverable', '==', true),
    verifiedArtists: C('artists').where('verified', '==', true),
    pendingApplications: C('artistApplications').where('status', '==', 'pending'),
    walletCards: C('walletCards'),
    stationVerified: C('walletCards').where('attendance', '==', 'station_verified'),
    autographs: C('autographs'),
    autographs30d: C('autographs').where('issuedAt', '>=', since),
    revoked: C('autographs').where('status', '==', 'revoked'),
    connections: C('connections').where('status', '==', 'accepted'),
    posts: C('posts'),
    publishedEvents: C('events').where('status', '==', 'published'),
    openTickets: C('tickets').where('status', '==', 'open'),
    openReports: C('reports').where('status', '==', 'open'),
    campaigns: C('campaigns'),
    deadRuns: C('automationRuns').where('status', '==', 'dead'),
  };
  const e = await Promise.all(Object.entries(keys).map(async ([k, q]) => [k, await n(q)] as const));
  return {
    at: now(),
    totals: Object.fromEntries(e) as Record<string, number>,
    registrations: Array.from({ length: 30 }, (_, i) => ({ date: day(29 - i), n: per[day(29 - i)] ?? 0 })),
    ai: (await getDoc(`aiBudget/${now().slice(0, 7)}`)) ?? { usd: 0, calls: 0 },
  };
}
admin.get('/staff/analytics', async (req, res) => {
  staff(req, 'analytics.read');
  res.json(await analytics());
});

admin.get('/staff/ai', async (req, res) => {
  staff(req, 'ai.marketing');
  res.json({
    configured: aiConfigured(),
    budget: Number(env('AI_MONTHLY_BUDGET_USD', '20')),
    spent: (await getDoc(`aiBudget/${now().slice(0, 7)}`))?.usd ?? 0,
    drafts: await rows(db.collection('aiDrafts').orderBy('at', 'desc').limit(50)),
  });
});
admin.post('/staff/ai/:role', async (req, res) => {
  const c = staff(req, 'ai.marketing');
  const k = parse(z.enum(AI_ROLE_IDS), req.params.role);
  const r = AI_ROLES[k];
  const { brief } = parse(z.object({ brief: z.string().trim().min(10).max(6000) }), req.body);
  const data =
    k === 'analyst' || k === 'director'
      ? `\n\nReal platform totals right now (the only verified figures you have):\n${JSON.stringify((await analytics()).totals)}`
      : '';
  const out = await ai(c, `marketing.${k}`, {
    effort: 'medium',
    system: `You are the ${r.label} for Same Set, a music platform where fans keep a wallet of concerts and verified artist autographs and meet people through shared taste. Positioning: "Your music. Your people. Your history." Voice: warm, plain, specific.\n\nYour job: ${r.job}\nDeliver: ${r.output}\n\nRules: you draft, people decide. Nothing you write is published, sent or paid for without human approval. Never invent statistics, quotes, endorsements, artist names, partnerships or results. Mark anything that needs checking with [verify]. Write in Markdown.`,
    prompt: brief + data,
  });
  const id = newId();
  await db
    .doc(`aiDrafts/${id}`)
    .set({ role: k, brief, text: out.text, model: out.model, status: 'needs_review', by: c.uid, at: now() });
  await audit(c.uid, 'ai.draft', `aiDrafts/${id}`, { role: k });
  res.status(201).json({ id, text: out.text, model: out.model });
});
admin.post('/staff/ai/drafts/:id/:decision', async (req, res) => {
  const c = staff(req, 'ai.marketing');
  const d = parse(z.enum(['use', 'discard']), req.params.decision);
  const x = await must(`aiDrafts/${pid(req)}`);
  if (x.status !== 'needs_review') fail(409, 'This draft was already handled.');
  let contentId: string | null = null;
  if (d === 'use') {
    staff(req, 'content.edit');
    contentId = newId();
    const title = `${AI_ROLES[x.role as keyof typeof AI_ROLES].label} draft`;
    await db
      .doc(`content/${contentId}`)
      .set({
        ...(resourceSchema('content').parse({ title, slug: `draft-${contentId.toLowerCase()}`, body: x.text }) as Doc),
        aiAssisted: true,
        tokens: searchTokens(title),
        archived: false,
        createdAt: now(),
        updatedAt: now(),
        createdBy: c.uid,
        updatedBy: c.uid,
      });
  }
  await db.doc(`aiDrafts/${x.id}`).update({ status: d === 'use' ? 'used' : 'discarded', contentId, decidedBy: c.uid });
  await audit(c.uid, `ai.${d}`, `aiDrafts/${x.id}`);
  res.json({ contentId });
});

admin.post('/staff/events/import', async (req, res) => {
  const c = staff(req, 'events.manage');
  const key =
    env('TICKETMASTER_API_KEY') ||
    fail(503, 'No ticketing partner is connected. Add a Ticketmaster API key on the server.', 'not_configured');
  await limit('tm-import', 30, 3600);
  const b = parse(
    z.object({
      keyword: z.string().trim().min(2).max(80),
      countryCode: z
        .string()
        .regex(/^[A-Z]{2}$/)
        .optional(),
    }),
    req.body,
  );
  const u = new URL('https://app.ticketmaster.com/discovery/v2/events.json');
  Object.entries({
    apikey: key,
    keyword: b.keyword,
    classificationName: 'music',
    size: '50',
    ...(b.countryCode ? { countryCode: b.countryCode } : {}),
  }).forEach(([k, v]) => u.searchParams.set(k, v));
  const r = await fetch(u, { signal: AbortSignal.timeout(15000) }).catch(() => null);
  if (!r?.ok) return fail(502, 'The ticketing partner did not respond.');
  const j = (await r.json()) as Doc;
  let n = 0;
  for (const e of j._embedded?.events ?? []) {
    const v = e._embedded?.venues?.[0],
      a = e._embedded?.attractions?.[0];
    if (!e.dates?.start?.localDate || !v?.city?.name || !/^[\w-]{1,60}$/.test(e.id)) continue;
    const d = resourceSchema('events').safeParse({
      title: String(e.name).slice(0, 200),
      artistName: String(a?.name ?? e.name).slice(0, 200),
      venueName: v.name ?? '',
      city: v.city.name,
      country: v.country?.name ?? 'Unknown',
      date: e.dates.start.localDate,
      startTime: String(e.dates.start.localTime ?? '').slice(0, 5),
      ticketUrl: /^https:/.test(e.url ?? '') ? e.url : '',
      source: 'partner',
      status: 'draft',
    });
    if (!d.success) continue;
    try {
      const x = d.data as Doc;
      await db
        .doc(`events/tm-${e.id}`)
        .create({
          ...x,
          provider: 'Ticketmaster',
          tokens: searchTokens(x.title, x.artistName, x.city, x.venueName),
          archived: false,
          createdAt: now(),
          updatedAt: now(),
          createdBy: c.uid,
          updatedBy: c.uid,
        });
      n++;
    } catch (err: any) {
      if (err.code !== 6) throw err;
    }
  }
  await audit(c.uid, 'events.import', 'events', { added: n, keyword: b.keyword });
  res.json({ added: n });
});
