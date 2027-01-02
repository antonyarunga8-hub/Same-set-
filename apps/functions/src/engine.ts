import { FieldValue } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions';
import { conditionsMet, DEFAULT_SETTINGS, fill, musicPrefsSchema, searchTokens, type Action } from '@same-set/core';
import { db } from './env';
import { listeningFor } from './music';
import { audit, blocked, getDoc, getMany, notify, now, pairId, rows, type Doc } from './lib';

const MAX_ATTEMPTS = 4;
const stamp = () => ({
  createdAt: now(),
  updatedAt: now(),
  createdBy: 'automation',
  updatedBy: 'automation',
  archived: false,
});
/** create() on a derived ID makes every action safe to retry. */
async function once(path: string, data: Doc): Promise<string> {
  try {
    await db.doc(path).create(data);
    return 'created';
  } catch (e: any) {
    if (e.code === 6) return 'already done';
    throw e;
  }
}

async function act(a: Action, p: Doc, key: string): Promise<string> {
  const t = (x: string) => fill(x, p).slice(0, 400);
  switch (a.type) {
    case 'notify_subject':
      return p.subjectUid &&
        (await notify(
          p.subjectUid,
          {
            kind: p.kind ?? 'system',
            title: t(a.title),
            body: t(a.body),
            link: p.link ?? a.link,
            promotional: a.promotional,
          },
          key,
        ))
        ? 'sent'
        : 'not sent (preference, consent or duplicate)';
    case 'notify_attendees': {
      const cards = await rows(
        db
          .collection('walletCards')
          .where('eventId', '==', p.eventId ?? '')
          .limit(2000),
      );
      let n = 0;
      for (const c of cards)
        if (
          await notify(
            c.ownerUid,
            { kind: 'events', title: t(a.title), body: t(a.body), link: `/app/wallet/${c.id}` },
            `${key}_${c.ownerUid}`,
          )
        )
          n++;
      return `sent to ${n}`;
    }
    case 'notify_role': {
      const team = await rows(db.collection('users').where('staffRoles', 'array-contains', a.role).limit(100));
      for (const u of team)
        await notify(u.id, { kind: 'system', title: t(a.title), body: t(a.body), link: a.link }, `${key}_${u.id}`);
      return `sent to ${team.length}`;
    }
    case 'create_ticket':
      return once(`tickets/${key}`, {
        subject: t(a.subject),
        category: a.category,
        status: 'open',
        priority: 'normal',
        assignee: '',
        body: JSON.stringify(p).slice(0, 2000),
        reply: '',
        requesterUid: p.subjectUid ?? null,
        tokens: searchTokens(t(a.subject)),
        ...stamp(),
      });
    case 'assign_ticket': {
      const team = await rows(db.collection('users').where('staffRoles', 'array-contains', a.role).limit(50));
      if (!team.length) return 'no agent holds that role';
      const load = await Promise.all(
        team.map(async (u) => ({
          u,
          n: (
            await db.collection('tickets').where('assigneeUid', '==', u.id).where('status', '==', 'open').count().get()
          ).data().count,
        })),
      );
      const { u } = load.sort((x, y) => x.n - y.n)[0]!;
      const prof = await getDoc(`profiles/${u.id}`);
      await db
        .doc(`tickets/${p.ticketId}`)
        .update({ assigneeUid: u.id, assignee: prof?.handle ?? '', updatedAt: now() });
      await notify(
        u.id,
        { kind: 'system', title: 'Ticket assigned to you', body: p.subject ?? '', link: '/admin/r/tickets' },
        key,
      );
      return `assigned to ${prof?.handle}`;
    }
    case 'create_crm_contact':
      return once(`crmContacts/${p.subjectUid ?? key}`, {
        name: p.name ?? 'Unnamed',
        kind: a.kind,
        stage: 'new',
        organisation: '',
        email: p.email ?? '',
        phone: '',
        assignee: '',
        source: 'platform',
        marketingConsent: false,
        tags: [],
        notes: '',
        tokens: searchTokens(p.name),
        ...stamp(),
      });
    case 'create_campaign_draft':
      return once(`campaigns/${key}`, {
        name: t(a.name),
        status: 'draft',
        objective: `Tell fans about ${p.title ?? 'this event'} on ${p.date ?? 'the event date'}.`,
        audience: p.city ? `Fans near ${p.city}` : '',
        channels: [],
        startDate: '',
        endDate: p.date ?? '',
        kpis: '',
        notes: 'Drafted automatically. Needs human approval before anything is published.',
        tokens: searchTokens(t(a.name)),
        ...stamp(),
      });
    case 'schedule_content': {
      const c = await getDoc(`content/${p.contentId}`);
      if (c?.status !== 'approved' || !c.publishAt) return 'nothing to schedule';
      await db.doc(`content/${p.contentId}`).update({ status: 'scheduled', updatedAt: now() });
      return `scheduled for ${c.publishAt}`;
    }
    case 'suggest_connection': {
      if (
        !p.subjectUid ||
        !p.otherUid ||
        (await blocked(p.subjectUid, p.otherUid)) ||
        (await getDoc(`connections/${pairId(p.subjectUid, p.otherUid)}`))
      )
        return 'not suggested';
      for (const u of [p.subjectUid, p.otherUid])
        await notify(
          u,
          {
            kind: 'social',
            title: 'Someone else saved that night',
            body: `Another fan was at ${p.eventTitle}. See your matches.`,
            link: '/app/people',
          },
          `${key}_${u}`,
        );
      return 'suggested';
    }
  }
}

export async function processEvent(id: string) {
  const ev = await getDoc(`outbox/${id}`);
  if (!ev || ev.status === 'done') return;
  for (const a of await rows(
    db.collection('automations').where('trigger', '==', ev.type).where('enabled', '==', true),
  )) {
    if (!a.archived && conditionsMet(a.conditions ?? [], ev.payload)) await runOne(`${a.id}_${id}`, a, ev);
  }
  await db.doc(`outbox/${id}`).update({ status: 'done', doneAt: now() });
}
async function runOne(runId: string, a: Doc, ev: Doc) {
  const ref = db.doc(`automationRuns/${runId}`);
  const claim = await db.runTransaction(async (t) => {
    const r = (await t.get(ref)).data();
    const at = Date.now();
    if (r && (r.status === 'succeeded' || r.status === 'dead' || (r.status === 'running' && r.leaseUntil > at)))
      return null;
    const attempts = (r?.attempts ?? 0) + 1;
    t.set(
      ref,
      {
        automationId: a.id,
        name: a.name,
        trigger: ev.type,
        eventId: ev.id,
        status: 'running',
        leaseUntil: at + 120_000,
        attempts,
        done: r?.done ?? {},
        startedAt: r?.startedAt ?? now(),
        updatedAt: now(),
      },
      { merge: true },
    );
    return { attempts, done: (r?.done ?? {}) as Record<string, string> };
  });
  if (!claim) return;
  try {
    for (const [i, action] of (a.actions as Action[]).entries()) {
      if (claim.done[i]) continue;
      claim.done[i] = `${action.type}: ${await act(action, ev.payload, `${runId}_${i}`)}`;
      await ref.update({ [`done.${i}`]: claim.done[i] });
    }
    await ref.update({ status: 'succeeded', error: FieldValue.delete(), updatedAt: now() });
  } catch (e) {
    const dead = claim.attempts >= MAX_ATTEMPTS;
    logger.error('automation failed', { runId, error: String(e) });
    await ref.update({
      status: dead ? 'dead' : 'retrying',
      error: String(e).slice(0, 300),
      nextAt: new Date(Date.now() + 60_000 * 2 ** claim.attempts).toISOString(),
      updatedAt: now(),
    });
  }
}
export async function retryRun(runId: string, force = false) {
  const r = await getDoc(`automationRuns/${runId}`);
  if (!r) return;
  if (force && r.status === 'dead') await db.doc(`automationRuns/${runId}`).update({ status: 'retrying', attempts: 0 });
  const [a, ev] = await Promise.all([getDoc(`automations/${r.automationId}`), getDoc(`outbox/${r.eventId}`)]);
  if (a && ev) await runOne(runId, a, ev);
}
/** Every five minutes: publish due content, retry failed runs, pick up events whose trigger never fired. */
export async function tick() {
  const t = now();
  const out = { published: 0, retried: 0, recovered: 0 };
  for (const c of await rows(
    db.collection('content').where('status', '==', 'scheduled').where('publishAt', '<=', t).limit(50),
  )) {
    await db.doc(`content/${c.id}`).update({ status: 'published', publishedAt: t, updatedAt: t });
    await audit('scheduler', 'content.publish', `content/${c.id}`, { publishAt: c.publishAt });
    out.published++;
  }
  for (const r of await rows(
    db.collection('automationRuns').where('status', '==', 'retrying').where('nextAt', '<=', t).limit(50),
  )) {
    await retryRun(r.id);
    out.retried++;
  }
  for (const r of await rows(
    db.collection('automationRuns').where('status', '==', 'running').where('leaseUntil', '<=', Date.now()).limit(20),
  )) {
    await retryRun(r.id);
    out.retried++;
  }
  for (const e of await rows(
    db
      .collection('outbox')
      .where('status', '==', 'pending')
      .where('at', '<=', new Date(Date.now() - 120_000).toISOString())
      .limit(50),
  )) {
    await processEvent(e.id);
    out.recovered++;
  }
  return out;
}

export async function reindex(uid: string) {
  const [u, p, cards] = await Promise.all([
    getDoc(`users/${uid}`),
    getDoc(`profiles/${uid}`),
    rows(db.collection('walletCards').where('ownerUid', '==', uid).limit(1000)),
  ]);
  if (!u || !p) return;
  const s = { ...DEFAULT_SETTINGS, ...u.settings };
  const mp = musicPrefsSchema.parse((await getDoc(`musicPrefs/${uid}`))?.prefs ?? {});
  const [listening, groups] = await Promise.all([
    mp.match.service || mp.match.history ? listeningFor(uid, mp.match, mp.hiddenArtists) : undefined,
    db.collectionGroup('members').where('uid', '==', uid).get(),
  ]);
  const ids = groups.docs.map((d) => d.ref.parent.parent!.id);
  const names = [...(await getMany('communities', ids)).values()].map((x) => x.name as string);
  await db.doc(`matchIndex/${uid}`).set({
    discoverable: s.discoverable && u.status === 'active',
    settings: {
      matchOnHumour: s.matchOnHumour,
      matchOnPersonality: s.matchOnPersonality,
      matchOnConcerts: s.matchOnConcerts,
    },
    profile: {
      favouriteArtists: p.favouriteArtists,
      favouriteSongs: p.favouriteSongs,
      genres: p.genres,
      humour: s.matchOnHumour ? p.humour : [],
      personality: s.matchOnPersonality ? p.personality : {},
    },
    concerts: s.matchOnConcerts ? cards.map((c) => c.eventId ?? `${c.artistName.toLowerCase()}|${c.date}`) : [],
    concertArtists: s.matchOnConcerts ? [...new Set(cards.map((c) => c.artistName))] : [],
    eventIds: s.matchOnConcerts ? cards.map((c) => c.eventId).filter(Boolean) : [],
    ...(listening ? { listening } : {}),
    communities: mp.match.communities ? names : [],
    // Used only to honour "people in my communities". It is never shown to anyone.
    groupIds: ids,
    audience: mp.audience,
    updatedAt: now(),
  });
}
