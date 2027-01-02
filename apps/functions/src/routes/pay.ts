import express, { Router } from 'express';
import { z } from 'zod';
import { checkoutSchema, kenyanPhone, PAY_PROVIDERS, payoutMethodSchema, toCsv } from '@same-set/core';
import { db } from '../env';
import {
  alertFinance,
  checkout,
  FLAG,
  GATEWAYS,
  paypalCall,
  paystackSigned,
  payTick,
  priceOf,
  providersReady,
  reconcile,
  refund,
  refundDone,
  settle,
  stockOf,
} from '../pay';
import {
  artistAccess,
  audit,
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
  parse,
  people,
  pid,
  rows,
  staff,
  type Doc,
} from '../lib';
import { conf, lock, macOf, same, unlock } from '../vault';

/** Mounted before the JSON reader, because signatures cover the exact bytes that were sent. */
export const hooks = Router();
const raw = express.raw({ type: () => true, limit: '1mb' });
/** Cloud Functions reads the body before Express does and keeps the original bytes here. */
const bytes = (req: express.Request): Buffer => {
  const b = (req as { rawBody?: unknown }).rawBody ?? req.body;
  return Buffer.isBuffer(b) ? b : Buffer.alloc(0);
};
const json = (b: Buffer): Doc => {
  try {
    return JSON.parse(b.toString()) as Doc;
  } catch {
    return fail(400, 'That message could not be read.', 'invalid');
  }
};
hooks.post('/api/public/hooks/paystack', raw, async (req, res) => {
  const body = bytes(req);
  if (!(await paystackSigned(body, req.headers))) {
    await limit('hook-alert:paystack', 5, 3600).then(
      () => alertFinance('bad_signature', 'A Paystack message with a wrong signature was refused.'),
      () => undefined,
    );
    res.status(401).json({ error: 'Signature not accepted.' });
    return;
  }
  const e = json(body);
  const ref = String(e.data?.reference ?? e.data?.transaction_reference ?? '');
  // The message only tells us to look. What counts is what Paystack answers when we ask.
  if (/^p_[\w-]{1,110}$/.test(ref) && e.event === 'charge.success' && (await getDoc(`payments/${ref}`)))
    await settle(ref);
  const rid = String(e.data?.refund_reference ?? '');
  if (/^r-[\w-]{36}$/.test(rid) && e.event === 'refund.processed') await refundDone(rid, 'succeeded', null);
  if (/^r-[\w-]{36}$/.test(rid) && e.event === 'refund.failed') await refundDone(rid, 'failed', null);
  if (String(e.event).startsWith('charge.dispute'))
    await alertFinance('dispute', `${e.event} from Paystack.`, ref || String(e.data?.transaction?.reference ?? ''));
  res.json({ ok: true });
});
hooks.post('/api/public/hooks/paypal', raw, async (req, res) => {
  const event = json(bytes(req));
  const h = (k: string) => String(req.headers[k] ?? '');
  const id = await conf('PAYPAL_WEBHOOK_ID');
  let ok = false;
  if (id && h('paypal-transmission-id')) {
    const r = await paypalCall('/v1/notifications/verify-webhook-signature', {
      auth_algo: h('paypal-auth-algo'),
      cert_url: h('paypal-cert-url'),
      transmission_id: h('paypal-transmission-id'),
      transmission_sig: h('paypal-transmission-sig'),
      transmission_time: h('paypal-transmission-time'),
      webhook_id: id,
      webhook_event: event,
    });
    ok = r.body?.verification_status === 'SUCCESS';
  }
  if (!ok) {
    await limit('hook-alert:paypal', 5, 3600).then(
      () => alertFinance('bad_signature', 'A PayPal message with a wrong signature was refused.'),
      () => undefined,
    );
    res.status(401).json({ error: 'Signature not accepted.' });
    return;
  }
  const e = event;
  const ref = String(e.resource?.custom_id ?? e.resource?.purchase_units?.[0]?.custom_id ?? '');
  if (/^p_[\w-]{1,110}$/.test(ref) && (await getDoc(`payments/${ref}`))) await settle(ref);
  res.json({ ok: true });
});
hooks.post('/api/public/hooks/mpesa/:id/:mac', raw, async (req, res) => {
  const id = pid(req);
  if (!same(String(req.params.mac), await macOf(`mpesa:${id}`))) {
    await limit('hook-alert:mpesa', 5, 3600).then(
      () => alertFinance('bad_signature', 'An M-Pesa message to a wrong address was refused.'),
      () => undefined,
    );
    res.status(401).json({ error: 'Not accepted.' });
    return;
  }
  const s = json(bytes(req)).Body?.stkCallback;
  const p = await getDoc(`payments/${id}`);
  if (p && s && s.CheckoutRequestID === p.providerRef) {
    const receipt = s.CallbackMetadata?.Item?.find((x: Doc) => x.Name === 'MpesaReceiptNumber')?.Value;
    if (/^[A-Z0-9]{6,20}$/.test(String(receipt ?? '')))
      await db.doc(`payments/${id}`).update({
        hint: { receipt: String(receipt) },
        ...(p.state === 'succeeded' && !p.receipt ? { receipt: String(receipt) } : {}),
      });
    await settle(id);
  }
  res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
});

export const pay = Router();
const offerOut = (o: Doc) => ({
  id: o.id,
  title: o.title,
  kind: o.kind,
  about: o.about,
  interval: o.interval,
  currency: o.currency,
  amount: priceOf(o),
  unlocks: o.unlocks,
  artistId: o.artistId || null,
  soldOut: stockOf(o) !== null && (o.held ?? 0) >= stockOf(o)!,
});
const payOut = (p: Doc) => ({
  id: p.id,
  title: p.title,
  kind: p.kind,
  amount: p.amount,
  currency: p.currency,
  provider: p.provider,
  channel: p.channel ?? null,
  state: p.state,
  number: p.number,
  receipt: p.receipt,
  refunded: p.refunded,
  reason: p.reason ?? null,
  renewal: p.renewal,
  at: p.at,
  paidAt: p.paidAt ?? null,
  redirect: p.state === 'pending' ? (p.redirect ?? null) : null,
});
pay.get('/pay', async (req, res) => {
  const c = me(req);
  const [offers, memberships, payments, bought, refunds, ready] = await Promise.all([
    rows(db.collection('offers').where('status', '==', 'available').limit(200)),
    rows(db.collection('memberships').where('uid', '==', c.uid)),
    rows(db.collection('payments').where('uid', '==', c.uid).orderBy('at', 'desc').limit(100)),
    rows(db.collection('entitlements').where('uid', '==', c.uid)),
    rows(db.collection('refunds').where('uid', '==', c.uid)),
    providersReady(),
  ]);
  const on = ready.filter((r) => r.ready).map((r) => r.id);
  res.json({
    ready,
    offers: offers
      .filter((o) => !o.archived && priceOf(o) > 0)
      .map((o) => ({
        ...offerOut(o),
        providers: on.filter(
          (p) => o[FLAG[p]] && (PAY_PROVIDERS[p].currencies as readonly string[]).includes(o.currency),
        ),
      })),
    memberships: memberships.map((m) => ({
      id: m.id,
      kind: m.kind,
      title: m.title,
      offerId: m.offerId,
      status: m.status,
      startedAt: m.startedAt,
      endsAt: m.endsAt,
      autoRenew: m.autoRenew,
      renewAt: m.renewAt,
      cardLabel: m.cardLabel,
    })),
    payments: payments.map(payOut),
    bought: bought.map((e) => ({
      id: e.id,
      title: e.title,
      kind: e.kind,
      unlocks: e.unlocks,
      active: e.active,
      pass: e.active ? (e.pass ?? null) : null,
      usedAt: e.usedAt ?? null,
      at: e.at,
    })),
    refunds: refunds.map((r) => ({
      id: r.id,
      paymentId: r.paymentId,
      amount: r.amount,
      currency: r.currency,
      status: r.status,
      at: r.at,
    })),
  });
});
pay.post('/pay/checkout', async (req, res) => {
  const c = meVerified(req);
  const b = parse(checkoutSchema, req.body);
  await limit(`pay:${c.uid}`, 15, 3600);
  const o = await must(`offers/${b.offerId}`, 'That item');
  const p = b.provider,
    info = PAY_PROVIDERS[p];
  if (o.status !== 'available' || o.archived || !(priceOf(o) > 0))
    fail(409, 'This is not for sale right now.', 'not_available');
  if (!o[FLAG[p]] || !(info.currencies as readonly string[]).includes(o.currency))
    fail(400, `${info.label} cannot be used for this.`, 'invalid');
  if (!(await GATEWAYS[p].configured())) fail(503, `${info.label} is not set up on this server yet.`, 'not_configured');
  if (b.autoRenew && (!info.renews || o.interval === 'once'))
    fail(400, 'This way to pay cannot renew by itself.', 'invalid');
  if (!['membership', 'artist_plan'].includes(o.kind)) {
    const has = await rows(
      db
        .collection('entitlements')
        .where('uid', '==', c.uid)
        .where('unlocks', '==', o.unlocks)
        .where('active', '==', true)
        .limit(1),
    );
    if (has.length && o.kind !== 'event_entry') fail(409, 'You already have this.', 'owned');
  }
  const phone = p === 'mpesa' ? parse(kenyanPhone, b.phone ?? '') : undefined;
  res.status(201).json(
    await checkout({ uid: c.uid, email: c.token.email! }, o, {
      provider: p,
      phone,
      autoRenew: b.autoRenew,
      requestId: b.requestId,
    }),
  );
});
pay.get('/pay/payments/:id', async (req, res) => {
  const c = me(req);
  let p = await must(`payments/${pid(req)}`, 'That payment');
  if (p.uid !== c.uid) fail(404, 'That payment was not found.', 'not_found');
  if (['created', 'pending', 'expired'].includes(p.state) && Date.now() - Date.parse(p.checkedAt ?? '2000') > 3000) {
    await db.doc(`payments/${p.id}`).update({ checkedAt: now() });
    p = { ...(await settle(p.id)), id: p.id };
  }
  res.json({
    ...payOut(p),
    refunds: (await rows(db.collection('refunds').where('paymentId', '==', p.id))).map((r) => ({
      id: r.id,
      amount: r.amount,
      status: r.status,
      at: r.at,
    })),
  });
});
pay.post('/pay/memberships/:id/:action', async (req, res) => {
  const c = me(req);
  const a = parse(z.enum(['cancel', 'resume']), req.params.action);
  const m = await must(`memberships/${pid(req)}`, 'That plan');
  if (m.uid !== c.uid) fail(404, 'That plan was not found.', 'not_found');
  if (m.status === 'ended') fail(409, 'This plan has already ended.');
  if (a === 'resume' && !m.card) fail(409, 'There is no saved card. Pay again to carry on.', 'no_card');
  await db
    .doc(`memberships/${m.id}`)
    .update(
      a === 'cancel'
        ? { autoRenew: false, renewAt: null, status: m.endsAt > now() ? 'cancelled' : 'ended', updatedAt: now() }
        : { autoRenew: true, renewAt: m.endsAt, remindAt: null, status: 'active', updatedAt: now() },
    );
  await audit(c.uid, `membership.${a}`, `memberships/${m.id}`);
  res.json({ ok: true, endsAt: m.endsAt });
});
pay.delete('/pay/memberships/:id/card', async (req, res) => {
  const c = me(req);
  const m = await must(`memberships/${pid(req)}`, 'That plan');
  if (m.uid !== c.uid) fail(404, 'That plan was not found.', 'not_found');
  await db
    .doc(`memberships/${m.id}`)
    .update({ card: null, cardLabel: null, cardFrom: null, autoRenew: false, renewAt: null, updatedAt: now() });
  res.json({ ok: true });
});
/** At the door: an event manager or the artist's team scans the pass. It works once. */
pay.post('/pay/passes/:code/use', async (req, res) => {
  const k = String(req.params.code).toUpperCase();
  if (!/^[A-Z0-9]{10}$/.test(k)) fail(400, 'That is not a pass code.');
  const e =
    (await rows(db.collection('entitlements').where('pass', '==', k).limit(1)))[0] ??
    fail(404, 'No pass has that code.', 'not_found');
  const ev = await getDoc(`events/${e.unlocks}`);
  const c = me(req);
  if (!c.staff.has('events.manage'))
    await artistAccess(
      req,
      ev?.artistId || fail(403, 'You cannot check passes for this event.', 'forbidden'),
      'events.edit',
    );
  await limit(`pass:${c.uid}`, 600, 3600);
  await db.runTransaction(async (t) => {
    const r = db.doc(`entitlements/${e.id}`),
      d = (await t.get(r)).data()!;
    if (!d.active) fail(409, 'This pass was refunded.', 'refunded');
    if (d.usedAt) fail(409, `This pass was already used at ${d.usedAt}.`, 'used');
    t.update(r, { usedAt: now(), usedBy: c.uid });
  });
  res.json({ ok: true, title: e.title, event: ev?.title ?? '' });
});

// ---- artists ----
const sums = (l: Doc[]) => {
  const o: Record<string, Record<string, number>> = {};
  for (const e of l)
    (o[e.currency] ??= { held: 0, available: 0, requested: 0, paid: 0 })[e.status] =
      (o[e.currency]![e.status] ?? 0) + e.amount;
  return o;
};
pay.get('/studio/:id/earnings', async (req, res) => {
  const { artist, owner } = await artistAccess(req, pid(req));
  if (!owner) fail(403, 'Only the artist can see earnings.', 'forbidden');
  const [e, p, m] = await Promise.all([
    rows(db.collection('earnings').where('artistId', '==', artist.id).limit(1000)),
    rows(db.collection('payouts').where('artistId', '==', artist.id).limit(100)),
    getDoc(`payoutMethods/${artist.id}`),
  ]);
  res.json({
    totals: sums(e),
    earnings: e
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 100)
      .map(({ title, amount, currency, status, availableAt, at, id }) => ({
        id,
        title,
        amount,
        currency,
        status,
        availableAt,
        at,
      })),
    payouts: p
      .sort((a, b) => b.at.localeCompare(a.at))
      .map(({ id, amount, currency, status, method, reference, at, paidAt }) => ({
        id,
        amount,
        currency,
        status,
        method,
        reference,
        at,
        paidAt,
      })),
    method: m ? { kind: m.kind, label: m.label } : null,
  });
});
pay.put('/studio/:id/payout-method', async (req, res) => {
  const { ctx, artist, owner } = await artistAccess(req, pid(req));
  if (!owner) fail(403, 'Only the artist can change this.', 'forbidden');
  if (Date.now() / 1000 - ctx.token.auth_time > 3600)
    fail(401, 'For your safety, sign in again before changing where money goes.', 'recent_login');
  const b = parse(payoutMethodSchema, req.body);
  const to = b.kind === 'mpesa' ? b.phone : b.email;
  const label =
    b.kind === 'mpesa'
      ? `M-Pesa number ending ${to.slice(-3)}`
      : `${b.kind === 'paypal' ? 'PayPal' : 'Payoneer'} ${to.replace(/^(.).*(@.*)$/, '$1***$2')}`;
  await db
    .doc(`payoutMethods/${artist.id}`)
    .set({ kind: b.kind, label, sealed: await lock(JSON.stringify(b), `payout:${artist.id}`), by: ctx.uid, at: now() });
  await audit(ctx.uid, 'payout.method', `payoutMethods/${artist.id}`, { kind: b.kind });
  await notify(ctx.uid, {
    kind: 'system',
    title: 'Your payout details changed',
    body: `Payouts now go to ${label}. If this was not you, contact support now.`,
    link: '/app/support',
  });
  res.json({ ok: true, label });
});
pay.post('/studio/:id/payouts', async (req, res) => {
  const { ctx, artist, owner } = await artistAccess(req, pid(req));
  if (!owner) fail(403, 'Only the artist can ask for a payout.', 'forbidden');
  const { currency } = parse(z.object({ currency: z.enum(['KES', 'USD']) }), req.body);
  const m = (await getDoc(`payoutMethods/${artist.id}`)) ?? fail(409, 'Add your payout details first.', 'no_method');
  if (m.kind === 'mpesa' && currency !== 'KES') fail(400, 'M-Pesa pays out in Kenyan shillings only.');
  const id = newId();
  const amount = await db.runTransaction(async (t) => {
    const q = await t.get(
      db
        .collection('earnings')
        .where('artistId', '==', artist.id)
        .where('status', '==', 'available')
        .where('currency', '==', currency)
        .limit(400),
    );
    const sum = q.docs.reduce((n, d) => n + d.data().amount, 0);
    if (sum <= 0) fail(409, 'There is nothing ready to pay out yet.', 'nothing');
    q.docs.forEach((d) => t.update(d.ref, { status: 'requested', payoutId: id }));
    t.set(db.doc(`payouts/${id}`), {
      artistId: artist.id,
      artistName: artist.name,
      ownerUid: ctx.uid,
      amount: sum,
      currency,
      method: m.label,
      kind: m.kind,
      sealed: m.sealed,
      status: 'requested',
      reference: null,
      at: now(),
    });
    return sum;
  });
  await audit(ctx.uid, 'payout.request', `payouts/${id}`, { amount, currency });
  res.status(201).json({ id, amount });
});

// ---- finance team ----
pay.get('/staff/finance', async (req, res) => {
  staff(req, 'finance.read');
  const P = db.collection('payments');
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const [ready, paid, alerts, recs, members] = await Promise.all([
    providersReady(),
    rows(P.where('state', '==', 'succeeded').where('paidAt', '>=', since).limit(5000)),
    rows(db.collection('financeAlerts').where('open', '==', true).limit(100)),
    rows(db.collection('reconciliations').orderBy('at', 'desc').limit(10)),
    rows(db.collection('memberships').where('status', 'in', ['active', 'past_due', 'cancelled']).limit(5000)),
  ]);
  const by: Record<string, { taken: number; refunded: number; count: number }> = {};
  for (const p of paid) {
    const x = (by[p.currency] ??= { taken: 0, refunded: 0, count: 0 });
    x.taken += p.amount;
    x.refunded += p.refunded;
    x.count++;
  }
  res.json({
    ready,
    totals: by,
    pending: (await P.where('state', '==', 'pending').count().get()).data().count,
    members: members.length,
    pastDue: members.filter((m) => m.status === 'past_due').length,
    alerts: alerts.sort((a, b) => b.at.localeCompare(a.at)),
    reconciliations: recs,
  });
});
pay.get('/staff/finance/payments', async (req, res) => {
  const c = staff(req, 'finance.read');
  const s = parse(z.enum(['all', 'pending', 'succeeded', 'failed', 'expired']).default('all'), req.query.state);
  let q = db.collection('payments').orderBy('at', 'desc');
  if (s !== 'all') q = q.where('state', '==', s);
  const csv = req.query.format === 'csv';
  const l = await rows(q.limit(csv ? 10000 : 100));
  const who = await people(l.map((p) => p.uid));
  const out = l.map((p) => ({ ...payOut(p), redirect: undefined, handle: who(p.uid).handle ?? 'former member' }));
  if (csv) {
    await audit(c.uid, 'finance.export', 'payments', { rows: l.length });
    res
      .type('text/csv')
      .attachment('payments.csv')
      .send(
        toCsv(out, [
          'number',
          'handle',
          'title',
          'amount',
          'currency',
          'provider',
          'channel',
          'state',
          'receipt',
          'refunded',
          'at',
          'paidAt',
        ]),
      );
  } else res.json(out);
});
pay.post('/staff/finance/payments/:id/check', async (req, res) => {
  staff(req, 'finance.read');
  res.json(payOut({ ...(await settle(pid(req))), id: pid(req) }));
});
pay.post('/staff/finance/payments/:id/refund', async (req, res) => {
  const c = staff(req, 'finance.refund');
  const b = parse(
    z.object({ amount: z.number().int().positive().max(1e10), reason: z.string().trim().min(5, 'Say why').max(200) }),
    req.body,
  );
  await limit(`refund:${c.uid}`, 60, 3600);
  res.status(201).json(await refund(c.uid, pid(req), b.amount, b.reason));
});
pay.get('/staff/finance/refunds', async (req, res) => {
  staff(req, 'finance.read');
  const l = await rows(db.collection('refunds').orderBy('at', 'desc').limit(100));
  const p = await getMany(
    'payments',
    l.map((r) => r.paymentId),
  );
  res.json(
    l.map((r) => ({ ...r, uid: undefined, title: p.get(r.paymentId)?.title, number: p.get(r.paymentId)?.number })),
  );
});
/** M-Pesa refunds are sent by a person in the M-Pesa portal. This records its reference, so the two can be matched. */
pay.post('/staff/finance/refunds/:id/sent', async (req, res) => {
  const c = staff(req, 'finance.refund');
  const b = parse(z.object({ reference: z.string().trim().min(6).max(60) }), req.body);
  const r = await must(`refunds/${pid(req)}`);
  if (r.status !== 'manual') fail(409, 'This refund is not waiting for a person.');
  await audit(c.uid, 'refund.recorded', `refunds/${r.id}`, { reference: b.reference });
  res.json(await refundDone(r.id, 'succeeded', b.reference));
});
pay.post('/staff/finance/reconcile', async (req, res) => {
  const c = staff(req, 'finance.refund');
  const { days } = parse(z.object({ days: z.number().int().min(1).max(31) }), req.body);
  await limit('reconcile', 12, 3600);
  res.json(await reconcile(c.uid, days));
});
pay.post('/staff/finance/alerts/:id/close', async (req, res) => {
  const c = staff(req, 'finance.refund');
  const { note } = parse(z.object({ note: z.string().trim().min(5, 'Say what you found').max(1000) }), req.body);
  await must(`financeAlerts/${pid(req)}`);
  await db.doc(`financeAlerts/${pid(req)}`).update({ open: false, note, closedBy: c.uid, closedAt: now() });
  await audit(c.uid, 'finance.alert_close', `financeAlerts/${pid(req)}`);
  res.json({ ok: true });
});
pay.get('/staff/finance/payouts', async (req, res) => {
  staff(req, 'finance.read');
  res.json((await rows(db.collection('payouts').orderBy('at', 'desc').limit(200))).map(({ sealed: _, ...p }) => p));
});
/** Opening the full payout details is a separate, recorded act. */
pay.post('/staff/finance/payouts/:id/details', async (req, res) => {
  const c = staff(req, 'finance.payout');
  const p = await must(`payouts/${pid(req)}`);
  await audit(c.uid, 'payout.details', `payouts/${p.id}`);
  res.json(JSON.parse(await unlock(p.sealed, `payout:${p.artistId}`)));
});
pay.post('/staff/finance/payouts/:id/:decision', async (req, res) => {
  const c = staff(req, 'finance.payout');
  const d = parse(z.enum(['paid', 'reject']), req.params.decision);
  const b = parse(
    z.object({ reference: z.string().trim().min(5, 'Enter the provider’s reference, or the reason').max(200) }),
    req.body,
  );
  const id = pid(req);
  const p = await db.runTransaction(async (t) => {
    const r = db.doc(`payouts/${id}`),
      p = (await t.get(r)).data() ?? fail(404, 'That payout was not found.');
    if (p.status !== 'requested') fail(409, 'This payout was already decided.');
    if (p.ownerUid === c.uid) fail(403, 'Someone else must approve your own payout.', 'forbidden');
    const e = await t.get(db.collection('earnings').where('payoutId', '==', id));
    t.update(
      r,
      d === 'paid'
        ? { status: 'paid', reference: b.reference, paidAt: now(), by: c.uid }
        : { status: 'rejected', reference: b.reference, by: c.uid },
    );
    e.docs.forEach((x) => t.update(x.ref, d === 'paid' ? { status: 'paid' } : { status: 'available', payoutId: null }));
    return p;
  });
  await audit(c.uid, `payout.${d}`, `payouts/${id}`, { reference: b.reference });
  await notify(
    p.ownerUid,
    {
      kind: 'system',
      title: d === 'paid' ? 'Payout sent' : 'Payout not sent',
      body: d === 'paid' ? `Reference ${b.reference}.` : b.reference,
      link: `/app/studio/${p.artistId}/earnings`,
    },
    `payout_${id}`,
  );
  res.json({ ok: true });
});
pay.post('/staff/finance/tick', async (req, res) => {
  staff(req, 'finance.refund');
  res.json(await payTick());
});
