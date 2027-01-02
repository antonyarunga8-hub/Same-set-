import { createHmac, randomUUID } from 'node:crypto';
import { logger } from 'firebase-functions';
import {
  addPeriod,
  artistPart,
  canMove,
  money,
  PAY_PROVIDERS,
  RENEWAL_RETRY_DAYS,
  type PayProvider,
  type PaymentState,
} from '@same-set/core';
import { db } from './env';
import { audit, code, fail, getDoc, must, newId, notify, now, rows, type Doc } from './lib';
import { conf, http, lock, macOf, origin, same, unlock } from './vault';

/**
 * The one rule everything here follows: a payment is successful only when our server asks the provider and the provider says
 * so, for the right amount and currency. Browsers and webhooks can only prompt us to ask.
 */
export interface Verdict {
  state: PaymentState;
  amount?: number;
  currency?: string;
  /** The provider's own receipt or transaction ID. */
  receipt?: string;
  channel?: string;
  reason?: string;
  card?: { code: string; email: string; label: string };
}
interface Gateway {
  configured(): Promise<boolean>;
  start(p: Doc, o: { email: string; phone?: string; back: string }): Promise<{ redirect?: string; ref: string }>;
  check(p: Doc): Promise<Verdict>;
  refund?(p: Doc, r: Doc): Promise<{ status: 'processing' | 'succeeded'; ref: string }>;
}
const down = (who: string): never =>
  fail(502, `${who} did not accept the request. Nothing was charged. Try again in a minute.`, 'provider');

// ---- Paystack: cards, Airtel Money and, where offered, Apple Pay, on Paystack's hosted page ----
const psk = async (path: string, body?: Doc) =>
  http(`${await origin('PAYSTACK', 'https://api.paystack.co')}${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${await conf('PAYSTACK_SECRET_KEY')}`, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
const paystackVerdict = (d: Doc): Verdict => ({
  state: d.status === 'success' ? 'succeeded' : ['failed', 'reversed'].includes(d.status) ? 'failed' : 'pending',
  amount: Number(d.amount),
  currency: d.currency,
  receipt: d.id ? String(d.id) : undefined,
  channel: d.channel,
  reason: d.status === 'failed' ? String(d.gateway_response ?? 'Declined').slice(0, 160) : undefined,
  card:
    d.channel === 'card' && d.authorization?.reusable
      ? {
          code: d.authorization.authorization_code,
          email: d.customer?.email,
          label: `${String(d.authorization.card_type ?? d.authorization.brand ?? 'Card').trim()} ending ${d.authorization.last4}`,
        }
      : undefined,
});
const paystack: Gateway = {
  configured: async () => !!(await conf('PAYSTACK_SECRET_KEY')),
  async start(p, o) {
    const r = await psk('/transaction/initialize', {
      email: o.email,
      amount: String(p.amount),
      currency: p.currency,
      reference: p.id,
      callback_url: o.back,
    });
    return r.body?.status === true ? { redirect: r.body.data.authorization_url, ref: p.id } : down('Paystack');
  },
  async check(p) {
    const r = await psk(`/transaction/verify/${encodeURIComponent(p.id)}`);
    return r.body?.status === true ? paystackVerdict(r.body.data) : { state: 'pending' };
  },
  async refund(p, r) {
    const x = await psk('/refund', {
      transaction: p.id,
      amount: r.amount,
      currency: p.currency,
      reference: r.id,
      merchant_note: r.reason,
    });
    if (x.status === 409) return { status: 'processing', ref: r.id }; // the same refund was already accepted
    return x.body?.status === true
      ? { status: x.body.data.status === 'processed' ? 'succeeded' : 'processing', ref: String(x.body.data.id) }
      : down('Paystack');
  },
};
export const paystackSigned = async (raw: Buffer, h: Record<string, unknown>): Promise<boolean> => {
  const hook = await conf('PAYSTACK_WEBHOOK_SECRET');
  if (hook) {
    const parts = String(h['paystack-signature'] ?? '')
      .split(',')
      .map((x) => x.trim());
    const t = parts.find((x) => x.startsWith('t='))?.slice(2) ?? '';
    if (!t || Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
    const want = createHmac('sha512', hook).update(`${t}.`).update(raw).digest('hex');
    return parts.some((x) => x.startsWith('v1=') && same(x.slice(3).split(':').at(-1)!, want));
  }
  const key = await conf('PAYSTACK_SECRET_KEY');
  return !!key && same(String(h['x-paystack-signature'] ?? ''), createHmac('sha512', key).update(raw).digest('hex'));
};

// ---- M-Pesa: a prompt on the payer's phone ----
const daraja = async () =>
  origin(
    'MPESA',
    (await conf('MPESA_LIVE')) === 'true' ? 'https://api.safaricom.co.ke' : 'https://sandbox.safaricom.co.ke',
  );
let mpesaToken: { t: string; until: number; o: string } | undefined;
async function mpesaCall(path: string, body: Doc) {
  const o = await daraja();
  if (!mpesaToken || mpesaToken.until < Date.now() || mpesaToken.o !== o) {
    const basic = Buffer.from(`${await conf('MPESA_CONSUMER_KEY')}:${await conf('MPESA_CONSUMER_SECRET')}`).toString(
      'base64',
    );
    const r = await http(`${o}/oauth/v1/generate?grant_type=client_credentials`, {
      headers: { Authorization: `Basic ${basic}` },
    });
    if (!r.body?.access_token) return down('M-Pesa');
    mpesaToken = { t: r.body.access_token, until: Date.now() + (Number(r.body.expires_in) - 60) * 1000, o };
  }
  return http(`${o}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${mpesaToken.t}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}
async function mpesaSign() {
  const Timestamp = new Date(Date.now() + 3 * 36e5).toISOString().replace(/\D/g, '').slice(0, 14); // Nairobi time
  const BusinessShortCode = await conf('MPESA_SHORTCODE');
  return {
    BusinessShortCode,
    Timestamp,
    Password: Buffer.from(`${BusinessShortCode}${await conf('MPESA_PASSKEY')}${Timestamp}`).toString('base64'),
  };
}
const mpesa: Gateway = {
  configured: async () => {
    for (const k of [
      'MPESA_CONSUMER_KEY',
      'MPESA_CONSUMER_SECRET',
      'MPESA_SHORTCODE',
      'MPESA_PASSKEY',
      'PUBLIC_ORIGIN',
    ])
      if (!(await conf(k))) return false;
    return true;
  },
  async start(p, o) {
    if (p.currency !== 'KES' || p.amount % 100)
      return fail(400, 'M-Pesa takes whole Kenyan shillings only.', 'invalid');
    const r = await mpesaCall('/mpesa/stkpush/v1/processrequest', {
      ...(await mpesaSign()),
      TransactionType: (await conf('MPESA_TILL')) ? 'CustomerBuyGoodsOnline' : 'CustomerPayBillOnline',
      Amount: String(p.amount / 100),
      PartyA: o.phone,
      PartyB: (await conf('MPESA_TILL')) || (await conf('MPESA_SHORTCODE')),
      PhoneNumber: o.phone,
      // Safaricom does not sign its callbacks, so the address itself carries a code only we can make.
      CallBackURL: `${await conf('PUBLIC_ORIGIN')}/api/public/hooks/mpesa/${p.id}/${await macOf(`mpesa:${p.id}`)}`,
      AccountReference: p.number.slice(0, 12),
      TransactionDesc: 'Same Set',
    });
    if (String(r.body?.errorMessage ?? '').includes('Unable to lock subscriber'))
      return fail(409, 'Your phone is still busy with another M-Pesa request. Wait a minute and try again.', 'busy');
    return r.body?.ResponseCode === '0' ? { ref: r.body.CheckoutRequestID } : down('M-Pesa');
  },
  async check(p) {
    if (!p.providerRef) return { state: 'pending' };
    const r = await mpesaCall('/mpesa/stkpushquery/v1/query', {
      ...(await mpesaSign()),
      CheckoutRequestID: p.providerRef,
    });
    if (r.status !== 200 || r.body?.ResultCode === undefined) return { state: 'pending' }; // "still being processed" arrives as an error
    const c = String(r.body.ResultCode);
    // The query confirms the request we made, whose amount only we set. It does not repeat the amount.
    if (c === '0')
      return { state: 'succeeded', amount: p.amount, currency: 'KES', channel: 'mpesa', receipt: p.hint?.receipt };
    return {
      state: 'failed',
      reason:
        {
          '1032': 'You cancelled the request.',
          '1037': 'Your phone could not be reached in time.',
          '1': 'There was not enough money in the M-Pesa account.',
          '2001': 'The M-Pesa PIN was not correct.',
        }[c] ?? 'M-Pesa could not complete the payment.',
    };
  },
};

// ---- PayPal: approved on PayPal's own page ----
const paypalHost = async () =>
  origin(
    'PAYPAL',
    (await conf('PAYPAL_LIVE')) === 'true' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com',
  );
let paypalToken: { t: string; until: number; o: string } | undefined;
export async function paypalCall(path: string, body?: Doc, key?: string, method?: string) {
  const o = await paypalHost();
  if (!paypalToken || paypalToken.until < Date.now() || paypalToken.o !== o) {
    const basic = Buffer.from(`${await conf('PAYPAL_CLIENT_ID')}:${await conf('PAYPAL_CLIENT_SECRET')}`).toString(
      'base64',
    );
    const r = await http(`${o}/v1/oauth2/token`, {
      method: 'POST',
      headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'grant_type=client_credentials',
    });
    if (!r.body?.access_token) return down('PayPal');
    paypalToken = { t: r.body.access_token, until: Date.now() + (Number(r.body.expires_in) - 60) * 1000, o };
  }
  return http(`${o}${path}`, {
    method: method ?? (body ? 'POST' : 'GET'),
    headers: {
      Authorization: `Bearer ${paypalToken.t}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(key ? { 'PayPal-Request-Id': key } : {}),
    },
    body: body && JSON.stringify(body),
    tries: key ? 3 : undefined,
  });
}
const cents = (x: unknown) => Math.round(Number(x) * 100);
const paypalVerdict = (o: Doc): Verdict => {
  const c = o.purchase_units?.[0]?.payments?.captures?.[0];
  if (!c) return { state: o.status === 'VOIDED' ? 'failed' : 'pending' };
  return {
    state: c.status === 'COMPLETED' ? 'succeeded' : ['DECLINED', 'FAILED'].includes(c.status) ? 'failed' : 'pending',
    amount: cents(c.amount?.value),
    currency: c.amount?.currency_code,
    receipt: c.id,
    channel: 'paypal',
    reason: ['DECLINED', 'FAILED'].includes(c.status) ? 'PayPal declined the payment.' : undefined,
  };
};
const paypal: Gateway = {
  configured: async () => !!((await conf('PAYPAL_CLIENT_ID')) && (await conf('PAYPAL_CLIENT_SECRET'))),
  async start(p, o) {
    const r = await paypalCall(
      '/v2/checkout/orders',
      {
        intent: 'CAPTURE',
        purchase_units: [
          {
            reference_id: p.id,
            custom_id: p.id,
            description: p.title.slice(0, 127),
            amount: { currency_code: p.currency, value: (p.amount / 100).toFixed(2) },
          },
        ],
        payment_source: {
          paypal: {
            experience_context: {
              return_url: o.back,
              cancel_url: o.back,
              shipping_preference: 'NO_SHIPPING',
              user_action: 'PAY_NOW',
            },
          },
        },
      },
      p.id,
    );
    const go = r.body?.links?.find((l: Doc) => l.rel === 'payer-action' || l.rel === 'approve')?.href;
    return r.body?.id && go ? { redirect: go, ref: r.body.id } : down('PayPal');
  },
  async check(p) {
    if (!p.providerRef) return { state: 'pending' };
    const r = await paypalCall(`/v2/checkout/orders/${p.providerRef}`);
    if (r.status !== 200) return { state: 'pending' };
    if (r.body.status !== 'APPROVED') return paypalVerdict(r.body);
    // The buyer agreed. Taking the money is our step, and the request ID makes repeating it safe.
    const c = await paypalCall(`/v2/checkout/orders/${p.providerRef}/capture`, {}, `${p.id}-capture`);
    return c.status < 300 && c.status > 199 ? paypalVerdict(c.body) : { state: 'pending' };
  },
  async refund(p, r) {
    const x = await paypalCall(
      `/v2/payments/captures/${p.receipt}/refund`,
      {
        amount: { currency_code: p.currency, value: (r.amount / 100).toFixed(2) },
        custom_id: r.id,
        note_to_payer: 'Refund from Same Set',
      },
      r.id,
    );
    return x.body?.id && ['COMPLETED', 'PENDING'].includes(x.body.status)
      ? { status: x.body.status === 'COMPLETED' ? 'succeeded' : 'processing', ref: x.body.id }
      : down('PayPal');
  },
};
export const GATEWAYS: Record<PayProvider, Gateway> = { paystack, mpesa, paypal };
export const FLAG: Record<PayProvider, string> = { paystack: 'byPaystack', mpesa: 'byMpesa', paypal: 'byPaypal' };

export const alertFinance = (kind: string, detail: string, paymentId = '') =>
  db.collection('financeAlerts').add({ kind, detail: detail.slice(0, 300), paymentId, open: true, at: now() });

// ---- checkout ----
/** Nothing entered means no limit. */
export const stockOf = (o: Doc | undefined) => (typeof o?.stock === 'number' ? o.stock : null);
export const priceOf = (o: Doc) => Math.round(Number(o.price) * 100);
export async function checkout(
  c: { uid: string; email: string },
  o: Doc,
  b: { provider: PayProvider; phone?: string; autoRenew: boolean; requestId: string },
) {
  const id = `p_${c.uid}_${b.requestId}`.slice(0, 100);
  const ref = db.doc(`payments/${id}`);
  const amount = priceOf(o);
  const p: Doc = {
    uid: c.uid,
    offerId: o.id,
    title: o.title,
    kind: o.kind,
    interval: o.interval,
    unlocks: o.unlocks,
    artistId: o.artistId || null,
    artistAmount: o.artistId ? artistPart(amount, Number(o.artistPercent ?? 0)) : 0,
    amount,
    currency: o.currency,
    provider: b.provider,
    autoRenew: b.autoRenew,
    renewal: false,
    state: 'created',
    number: `SS${code(8)}`,
    providerRef: null,
    receipt: null,
    refunded: 0,
    at: now(),
    updatedAt: now(),
  };
  const first = await db.runTransaction(async (t) => {
    const had = (await t.get(ref)).data();
    if (had) return had;
    const stock = stockOf(o);
    if (stock !== null) {
      const or = db.doc(`offers/${o.id}`),
        sold = ((await t.get(or)).data()?.held ?? 0) as number;
      if (sold >= stock) fail(409, 'This has sold out.', 'sold_out');
      t.update(or, { held: sold + 1 });
    }
    t.set(ref, p);
    return null;
  });
  // The same button pressed twice gets the same payment back, never a second one.
  if (first) return { id, redirect: first.redirect ?? null, state: first.state };
  try {
    const s = await GATEWAYS[b.provider].start(
      { ...p, id },
      {
        email: c.email,
        phone: b.phone,
        back: `${await conf('PUBLIC_ORIGIN', 'http://localhost:5273')}/app/pay/p/${id}`,
      },
    );
    await ref.update({ state: 'pending', providerRef: s.ref, redirect: s.redirect ?? null, updatedAt: now() });
    return { id, redirect: s.redirect ?? null, state: 'pending' };
  } catch (e) {
    await finish(id, { state: 'failed', reason: 'The payment could not be started.' });
    throw e;
  }
}
const release = async (p: Doc) => {
  await db.runTransaction(async (t) => {
    const r = db.doc(`offers/${p.offerId}`),
      o = (await t.get(r)).data();
    if (o && stockOf(o) !== null) t.update(r, { held: Math.max(0, (o.held ?? 0) - 1) });
  });
};
/** Writes the result once. Everything the payment unlocks is written in the same transaction, so neither can exist alone. */
export async function finish(id: string, v: Verdict): Promise<Doc> {
  const ref = db.doc(`payments/${id}`);
  // A card is kept only for someone who asked for renewals.
  const card =
    v.card && (await getDoc(ref.path))?.autoRenew ? await lock(JSON.stringify(v.card), `card:${id}`) : undefined;
  let changed = false,
    wrong = '';
  const p: Doc = await db.runTransaction(async (t): Promise<Doc> => {
    changed = false;
    wrong = '';
    const p = (await t.get(ref)).data() ?? fail(404, 'That payment was not found.', 'not_found');
    if (!canMove(p.state, v.state)) return { ...p, id };
    if (v.state === 'succeeded' && (v.amount !== p.amount || v.currency !== p.currency)) {
      wrong = `Expected ${p.amount} ${p.currency}, the provider reported ${v.amount} ${v.currency}.`;
      if (p.held !== 'amount') t.update(ref, { held: 'amount', updatedAt: now() });
      else wrong = '';
      return { ...p, id };
    }
    const at = now();
    const next: Doc = {
      ...p,
      state: v.state,
      receipt: v.receipt ?? p.receipt,
      channel: v.channel ?? null,
      reason: v.reason ?? null,
      updatedAt: at,
      ...(v.state === 'succeeded' ? { paidAt: at } : {}),
    };
    if (v.state === 'succeeded') {
      const member = p.kind === 'membership' || p.kind === 'artist_plan';
      const mref = db.doc(`memberships/${p.uid}_${p.kind}`);
      const m = member ? (await t.get(mref)).data() : undefined;
      if (member) {
        // Time already paid for is never lost: a new period is added after it.
        const from = m && m.endsAt > at ? m.endsAt : at;
        const renews = p.autoRenew && p.interval !== 'once' && !!(card ?? (p.renewal ? m?.card : null));
        t.set(mref, {
          uid: p.uid,
          kind: p.kind,
          offerId: p.offerId,
          title: p.title,
          status: 'active',
          startedAt: m?.startedAt ?? at,
          endsAt: p.interval === 'once' ? '9999-12-31T00:00:00.000Z' : addPeriod(from, p.interval),
          autoRenew: renews,
          renewAt: renews ? addPeriod(from, p.interval) : null,
          remindAt:
            renews || p.interval === 'once'
              ? null
              : new Date(Date.parse(addPeriod(from, p.interval)) - 3 * 864e5).toISOString(),
          card: card ?? m?.card ?? null,
          cardFrom: card ? id : (m?.cardFrom ?? null),
          cardLabel: (card && v.card?.label) || m?.cardLabel || null,
          tries: 0,
          updatedAt: at,
        });
      } else
        t.set(db.doc(`entitlements/${id}`), {
          uid: p.uid,
          kind: p.kind,
          unlocks: p.unlocks,
          title: p.title,
          paymentId: id,
          active: true,
          at,
          ...(p.kind === 'event_entry' ? { pass: code(10), usedAt: null } : {}),
        });
      if (p.artistId && p.artistAmount > 0)
        t.set(db.doc(`earnings/${id}`), {
          artistId: p.artistId,
          paymentId: id,
          title: p.title,
          amount: p.artistAmount,
          currency: p.currency,
          status: 'held',
          availableAt: new Date(Date.now() + 14 * 864e5).toISOString(),
          at,
        });
    }
    t.update(ref, {
      state: next.state,
      receipt: next.receipt,
      channel: next.channel,
      reason: next.reason,
      updatedAt: at,
      ...(next.paidAt ? { paidAt: at } : {}),
    });
    changed = true;
    return { ...next, id };
  });
  if (wrong) await alertFinance('amount_mismatch', wrong, id);
  if (changed) {
    await audit('payments', `payment.${v.state}`, ref.path, { provider: p.provider });
    if (v.state === 'succeeded')
      await notify(
        p.uid,
        {
          kind: 'system',
          title: 'Payment received',
          body: `${p.title}: ${money(p.amount, p.currency)}. Receipt ${p.number}.`,
          link: `/app/pay/p/${id}`,
        },
        `pay_${id}`,
      );
    else if (v.state === 'failed' || v.state === 'expired') {
      await release(p);
      if (v.state === 'failed') {
        const n = (
          await db
            .collection('payments')
            .where('uid', '==', p.uid)
            .where('state', '==', 'failed')
            .where('updatedAt', '>=', new Date(Date.now() - 36e5).toISOString())
            .count()
            .get()
        ).data().count;
        if (n === 5) await alertFinance('many_failures', 'Five failed payments from one account in an hour.', id);
      }
    }
  }
  return p;
}
/** Asks the provider, then records the answer. Safe to call as often as needed, from anywhere. */
export async function settle(id: string): Promise<Doc> {
  const p = await must(`payments/${id}`, 'That payment');
  if (p.state === 'succeeded' || p.state === 'failed') return p;
  const v = await GATEWAYS[p.provider as PayProvider].check(p);
  const old = Date.now() - Date.parse(p.at);
  if (v.state === 'pending')
    return p.state !== 'expired' && old > (p.provider === 'mpesa' ? 20 * 60e3 : 24 * 36e5)
      ? finish(id, { state: 'expired', reason: 'The payment was not completed in time.' })
      : p;
  return finish(id, v);
}

// ---- refunds ----
export async function refund(actor: string, paymentId: string, amount: number, reason: string): Promise<Doc> {
  const ref = db.doc(`payments/${paymentId}`),
    id = `r-${randomUUID()}`;
  const p = await db.runTransaction(async (t) => {
    const p = (await t.get(ref)).data() ?? fail(404, 'That payment was not found.', 'not_found');
    if (p.state !== 'succeeded') fail(409, 'Only a completed payment can be refunded.');
    if (p.uid === actor) fail(403, 'Someone else must refund your own payment.', 'forbidden');
    if (p.refunded + amount > p.amount)
      fail(409, `At most ${money(p.amount - p.refunded, p.currency)} can still be refunded.`, 'too_much');
    // The amount is set aside first, so two people refunding at once can never return too much.
    t.update(ref, { refunded: p.refunded + amount, updatedAt: now() });
    t.set(db.doc(`refunds/${id}`), {
      paymentId,
      uid: p.uid,
      amount,
      currency: p.currency,
      provider: p.provider,
      reason,
      status: 'requested',
      by: actor,
      ref: null,
      at: now(),
      updatedAt: now(),
    });
    return { ...p, id: paymentId } as Doc;
  });
  const g = GATEWAYS[p.provider as PayProvider];
  if (!g.refund) {
    await db.doc(`refunds/${id}`).update({ status: 'manual' });
    await audit(actor, 'refund.manual', `refunds/${id}`, { amount });
    return { id, status: 'manual' };
  }
  try {
    const r = await g.refund(p, { id, amount, reason });
    await db
      .doc(`refunds/${id}`)
      .update({ status: r.status === 'succeeded' ? 'processing' : r.status, ref: r.ref, updatedAt: now() });
    await audit(actor, 'refund.sent', `refunds/${id}`, { amount });
    return r.status === 'succeeded' ? refundDone(id, 'succeeded', r.ref) : { id, status: r.status };
  } catch (e) {
    await refundDone(id, 'failed', null);
    throw e;
  }
}
export async function refundDone(id: string, status: 'succeeded' | 'failed', ref: string | null): Promise<Doc> {
  const r = await db.runTransaction(async (t) => {
    const rr = db.doc(`refunds/${id}`),
      r = (await t.get(rr)).data();
    if (!r || ['succeeded', 'failed'].includes(r.status)) return null;
    const pr = db.doc(`payments/${r.paymentId}`),
      er = db.doc(`earnings/${r.paymentId}`),
      nr = db.doc(`entitlements/${r.paymentId}`);
    const [p, e, n] = await t.getAll(pr, er, nr);
    const pay = p!.data()!;
    const member = pay.kind === 'membership' || pay.kind === 'artist_plan';
    const mr = db.doc(`memberships/${pay.uid}_${pay.kind}`);
    const m = member ? (await t.get(mr)).data() : undefined;
    t.update(rr, { status, ...(ref ? { ref } : {}), updatedAt: now() });
    if (status === 'failed') t.update(pr, { refunded: Math.max(0, pay.refunded - r.amount) });
    else {
      const all = pay.refunded >= pay.amount;
      if (all && n!.exists) t.update(nr, { active: false });
      if (all && m && m.endsAt > now())
        t.update(mr, { status: 'ended', endsAt: now(), autoRenew: false, renewAt: null, remindAt: null });
      if (e!.exists) {
        const left = artistPart(pay.artistAmount, ((pay.amount - pay.refunded) / pay.amount) * 100);
        // Earnings already paid out are carried as a debt against the next payout.
        if (e!.data()!.status === 'paid')
          t.set(db.doc(`earnings/${id}`), {
            ...e!.data()!,
            amount: left - e!.data()!.amount,
            status: 'available',
            availableAt: now(),
            title: `Refund: ${pay.title}`,
            at: now(),
          });
        else t.update(er, { amount: left, ...(left ? {} : { status: 'reversed' }) });
      }
    }
    return { ...r, title: pay.title } as Doc;
  });
  if (r && status === 'succeeded')
    await notify(
      r.uid,
      {
        kind: 'system',
        title: 'Refund sent',
        body: `${r.title}: ${money(r.amount, r.currency)}. Your bank or phone company may take some days to show it.`,
        link: `/app/pay/p/${r.paymentId}`,
      },
      `refund_${id}`,
    );
  if (r && status === 'failed')
    await alertFinance('refund_failed', 'The provider could not make this refund.', r.paymentId);
  return { id, status };
}

// ---- every five minutes ----
export async function payTick() {
  const t = now();
  const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
  const out = { checked: 0, renewed: 0, ended: 0, reminded: 0 };
  for (const p of await rows(
    db
      .collection('payments')
      .where('state', 'in', ['created', 'pending'])
      .where('at', '<=', ago(120_000))
      .orderBy('at')
      .limit(50),
  )) {
    await settle(p.id).catch((e) => logger.warn('payment check failed', { id: p.id, error: String(e) }));
    out.checked++;
  }
  for (const r of await rows(
    db.collection('refunds').where('status', '==', 'processing').where('updatedAt', '<=', ago(36e5)).limit(20),
  ))
    await checkRefund(r);
  for (const e of await rows(
    db.collection('earnings').where('status', '==', 'held').where('availableAt', '<=', t).limit(200),
  ))
    await db.doc(`earnings/${e.id}`).update({ status: 'available' });
  for (const m of await rows(
    db.collection('memberships').where('autoRenew', '==', true).where('renewAt', '<=', t).limit(25),
  )) {
    await renew(m).catch((e) => logger.error('renewal failed', { id: m.id, error: String(e) }));
    out.renewed++;
  }
  for (const m of await rows(
    db.collection('memberships').where('remindAt', '<=', t).where('remindAt', '>', '').limit(100),
  )) {
    await notify(
      m.uid,
      {
        kind: 'system',
        title: `${m.title} ends soon`,
        body: `It ends on ${m.endsAt.slice(0, 10)} and does not renew by itself. Pay again to keep it.`,
        link: '/app/pay',
      },
      `remind_${m.id}_${m.endsAt.slice(0, 10)}`,
    );
    await db.doc(`memberships/${m.id}`).update({ remindAt: null });
    out.reminded++;
  }
  for (const m of await rows(
    db
      .collection('memberships')
      .where('status', 'in', ['active', 'past_due', 'cancelled'])
      .where('endsAt', '<=', t)
      .limit(100),
  )) {
    if (m.autoRenew) continue; // a renewal is still being tried
    await db.doc(`memberships/${m.id}`).update({ status: 'ended', updatedAt: t });
    await notify(
      m.uid,
      { kind: 'system', title: `${m.title} has ended`, body: 'You can join again at any time.', link: '/app/pay' },
      `ended_${m.id}_${m.endsAt.slice(0, 10)}`,
    );
    out.ended++;
  }
  return out;
}
async function checkRefund(r: Doc) {
  if (r.provider === 'paystack') {
    const x = await psk(`/refund/${r.ref}`);
    if (x.body?.data?.status === 'processed') await refundDone(r.id, 'succeeded', null);
    else if (x.body?.data?.status === 'failed') await refundDone(r.id, 'failed', null);
  } else if (r.provider === 'paypal') {
    const x = await paypalCall(`/v2/payments/refunds/${r.ref}`);
    if (x.body?.status === 'COMPLETED') await refundDone(r.id, 'succeeded', null);
    else if (['FAILED', 'CANCELLED'].includes(x.body?.status)) await refundDone(r.id, 'failed', null);
  }
}
async function renew(m: Doc) {
  const ref = db.doc(`memberships/${m.id}`);
  const o = await getDoc(`offers/${m.offerId}`);
  const stop = async (why: string) => {
    await ref.update({
      autoRenew: false,
      renewAt: null,
      status: m.endsAt > now() ? 'cancelled' : 'ended',
      updatedAt: now(),
    });
    await notify(
      m.uid,
      { kind: 'system', title: `${m.title} will not renew`, body: why, link: '/app/pay' },
      `stop_${m.id}_${m.endsAt.slice(0, 10)}`,
    );
  };
  if (!o || o.status !== 'available' || o.archived || !o.byPaystack) return stop('This plan is no longer offered.');
  const amount = priceOf(o);
  const last = await getDoc(`payments/${m.cardFrom}`);
  // A new price needs a new yes. We never charge more than was agreed.
  if (last && (amount !== last.amount || o.currency !== last.currency))
    return stop('The price has changed, so we did not charge you. Choose a plan to carry on.');
  const id = `p_${m.id}_${m.endsAt.slice(0, 10)}_${m.tries}`;
  const pr = db.doc(`payments/${id}`);
  const p: Doc = {
    uid: m.uid,
    offerId: o.id,
    title: o.title,
    kind: o.kind,
    interval: o.interval,
    unlocks: '',
    artistId: o.artistId || null,
    artistAmount: o.artistId ? artistPart(amount, Number(o.artistPercent ?? 0)) : 0,
    amount,
    currency: o.currency,
    provider: 'paystack',
    autoRenew: true,
    renewal: true,
    state: 'pending',
    number: `SS${code(8)}`,
    providerRef: id,
    receipt: null,
    refunded: 0,
    at: now(),
    updatedAt: now(),
  };
  const made = await pr.create(p).then(
    () => true,
    (e) => (e.code === 6 ? false : Promise.reject(e)),
  );
  let v: Verdict;
  if (made) {
    const card = JSON.parse(await unlock(m.card, `card:${m.cardFrom}`)) as { code: string; email: string };
    const r = await psk('/transaction/charge_authorization', {
      email: card.email,
      amount: String(amount),
      currency: o.currency,
      reference: id,
      authorization_code: card.code,
    });
    v =
      r.body?.status === true
        ? paystackVerdict(r.body.data)
        : r.status === 0 || r.status >= 500
          ? { state: 'pending' }
          : { state: 'failed', reason: 'The card could not be charged.' };
  } else v = await GATEWAYS.paystack.check({ id });
  if (v.state === 'pending') return; // the next round asks again with the same reference
  const done = await finish(id, { ...v, card: undefined });
  if (done.state === 'succeeded') return;
  const days = RENEWAL_RETRY_DAYS[m.tries as 0];
  if (days === undefined) return stop('We could not charge your card after several tries.');
  await ref.update({
    status: 'past_due',
    tries: m.tries + 1,
    renewAt: new Date(Date.now() + days * 864e5).toISOString(),
    updatedAt: now(),
  });
  await notify(
    m.uid,
    {
      kind: 'system',
      title: 'Your card was declined',
      body: `We will try again in ${days === 1 ? 'a day' : `${days} days`}. You still have access. You can also pay another way.`,
      link: '/app/pay',
    },
    `declined_${id}`,
  );
}
/** Compares our records with the providers' for a period. Differences are reported to people, and confirmed payments are settled. */
export async function reconcile(actor: string, days: number) {
  const l = await rows(
    db
      .collection('payments')
      .where('at', '>=', new Date(Date.now() - days * 864e5).toISOString())
      .orderBy('at')
      .limit(500),
  );
  const diffs: Doc[] = [];
  for (const p of l) {
    const v = await GATEWAYS[p.provider as PayProvider].check(p).catch(() => null);
    if (!v) diffs.push({ id: p.id, ours: p.state, theirs: 'no answer' });
    else if (v.state !== p.state && !(v.state === 'pending' && p.state !== 'succeeded')) {
      diffs.push({ id: p.id, ours: p.state, theirs: v.state });
      await finish(p.id, v);
    } else if (v.state === 'succeeded' && (v.amount !== p.amount || v.currency !== p.currency))
      diffs.push({ id: p.id, ours: `${p.amount} ${p.currency}`, theirs: `${v.amount} ${v.currency}` });
  }
  const id = newId();
  const rec = { by: actor, days, checked: l.length, diffs, at: now() };
  await db.doc(`reconciliations/${id}`).set(rec);
  await audit(actor, 'finance.reconcile', `reconciliations/${id}`, { checked: l.length, differences: diffs.length });
  return { id, ...rec };
}
/** What someone may open: an active membership, or something they bought. */
export async function access(uid: string): Promise<{ member: boolean; unlocked: Set<string> }> {
  const [m, e] = await Promise.all([
    rows(db.collection('memberships').where('uid', '==', uid)),
    rows(db.collection('entitlements').where('uid', '==', uid).where('active', '==', true)),
  ]);
  return {
    member: m.some((x) => x.status !== 'ended' && (x.endsAt > now() || x.status === 'past_due')),
    unlocked: new Set(e.map((x) => x.unlocks).filter(Boolean)),
  };
}
export const providersReady = async () =>
  Promise.all(
    (Object.keys(PAY_PROVIDERS) as PayProvider[]).map(async (id) => ({ id, ready: await GATEWAYS[id].configured() })),
  );
