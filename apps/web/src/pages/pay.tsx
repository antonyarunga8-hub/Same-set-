import { useEffect, useState } from 'react';
import { Link, useNavigate, useOutletContext, useParams } from 'react-router';
import { money, PAY_PROVIDERS, type PayProvider } from '@same-set/core';
import { del, download, fmtDate, fmtTime, IOS_APP, post, put, useGet, useRefresh, words, type Me } from '../lib';
import { Qr } from '../card';
import {
  Button,
  Check,
  Empty,
  Field,
  Form,
  Head,
  Load,
  Modal,
  Panel,
  Reason,
  Select,
  Stat,
  Status,
  Text,
  useAction,
} from '../ui';
import { InPhase } from '../charts';

interface Offer {
  id: string;
  title: string;
  kind: string;
  about: string;
  interval: 'once' | 'month' | 'year';
  currency: string;
  amount: number;
  unlocks: string;
  soldOut: boolean;
  providers: PayProvider[];
}
const KIND: Record<string, string> = {
  membership: 'Membership',
  artist_plan: 'Artist plan',
  course: 'Course',
  asset_pack: 'Sound pack',
  event_entry: 'Concert entry',
};
const EVERY = { once: '', month: ' a month', year: ' a year' };
const STATE: Record<string, string> = {
  created: 'Starting',
  pending: 'Waiting',
  succeeded: 'Paid',
  failed: 'Not paid',
  expired: 'Timed out',
};
export const State = ({ s, refunded, amount }: { s: string; refunded?: number; amount?: number }) =>
  refunded ? (
    <Status v={refunded >= (amount ?? 0) ? 'Refunded' : 'Partly refunded'} />
  ) : (
    <Status v={STATE[s] ?? words(s)} good={s === 'succeeded'} bad={s === 'failed'} />
  );

export function Checkout({ o, close }: { o: Offer; close: () => void }) {
  const [p, set] = useState<PayProvider>(o.providers[0]!),
    [phone, setPhone] = useState(''),
    [renew, setRenew] = useState(false);
  const [requestId, next] = useState(() => crypto.randomUUID());
  const go = useNavigate();
  const info = PAY_PROVIDERS[p];
  const r = useRefresh();
  const a = useAction(
    async () => {
      try {
        const x = await post('/pay/checkout', {
          offerId: o.id,
          provider: p,
          phone: phone || undefined,
          autoRenew: renew && info.renews && o.interval !== 'once',
          requestId,
        });
        if (x.redirect) location.assign(x.redirect);
        else go(`/app/pay/p/${x.id}`);
      } catch (e) {
        // A refused start is over. An unclear one, like a lost connection, keeps its number so it cannot charge twice.
        if ((e as { status?: number }).status) next(crypto.randomUUID());
        throw e;
      }
    },
    { then: () => r('/pay') },
  );
  return (
    <Modal title={o.title} close={close}>
      <p className="show text-3xl tabular-nums">
        {money(o.amount, o.currency)}
        <span className="font-sans text-base font-normal tracking-normal text-dim">{EVERY[o.interval]}</span>
      </p>
      {o.about && <p className="mt-3 whitespace-pre-line text-dim">{o.about}</p>}
      <Form on={() => a.mutate()} className="mt-6 space-y-5">
        <fieldset>
          <legend className="mb-2 font-semibold">How to pay</legend>
          <div className="space-y-3">
            {o.providers.map((x) => (
              <label key={x} className={`panel flex cursor-pointer gap-3 p-4 ${x === p ? '!border-blue' : ''}`}>
                <input
                  type="radio"
                  name="provider"
                  className="mt-1 size-5 shrink-0 accent-[var(--blue)]"
                  checked={x === p}
                  onChange={() => set(x)}
                />
                <span>
                  <span className="font-semibold">{PAY_PROVIDERS[x].label}</span>
                  <span className="block text-[0.95rem] text-dim">{PAY_PROVIDERS[x].about}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        {p === 'mpesa' && (
          <Text
            label="M-Pesa number"
            type="tel"
            auto="tel"
            value={phone}
            on={setPhone}
            required
            help="Like 0712 345 678. We do not keep it."
          />
        )}
        {o.interval !== 'once' &&
          (info.renews ? (
            <Check
              label={`Renew by itself each ${o.interval}`}
              help={`Only with a card. ${money(o.amount, o.currency)} each ${o.interval} until you stop it, which takes one tap. If the price changes we ask you first.`}
              value={renew}
              on={setRenew}
            />
          ) : (
            <p className="text-dim">
              This pays for one {o.interval}. It does not renew. We remind you three days before it ends.
            </p>
          ))}
        <p className="text-[0.95rem] text-dim">{info.limits}</p>
        <div className="flex justify-end gap-3">
          <Button onClick={close}>Cancel</Button>
          <Button type="submit" kind="main" busy={a.isPending}>
            Pay {money(o.amount, o.currency)}
          </Button>
        </div>
      </Form>
    </Modal>
  );
}
export function Offers({ kind, unlocks, empty }: { kind: string[]; unlocks?: string; empty: string }) {
  const q = useGet('/pay');
  const [o, set] = useState<Offer | null>(null);
  if (IOS_APP) return <p className="text-dim">Purchases are not available in the iOS app.</p>;
  return (
    <Load q={q}>
      {(d) => {
        const l: Offer[] = d.offers.filter((x: Offer) => kind.includes(x.kind) && (!unlocks || x.unlocks === unlocks));
        return l.length ? (
          <>
            <ul className="border-b border-line">
              {l.map((x) => (
                <li key={x.id} className="flex flex-wrap items-center justify-between gap-4 border-t border-line py-4">
                  <span className="min-w-0 flex-1 basis-60">
                    <span className="font-semibold">{x.title}</span>
                    <span className="block text-dim">{x.about || KIND[x.kind]}</span>
                  </span>
                  <span className="font-semibold tabular-nums">
                    {money(x.amount, x.currency)}
                    {EVERY[x.interval]}
                  </span>
                  {x.soldOut ? (
                    <span className="text-dim">Sold out</span>
                  ) : x.providers.length ? (
                    <Button kind="main" onClick={() => set(x)}>
                      Choose
                    </Button>
                  ) : (
                    <span className="text-dim">Payments are not set up yet</span>
                  )}
                </li>
              ))}
            </ul>
            {o && <Checkout o={o} close={() => set(null)} />}
          </>
        ) : (
          <p className="text-dim">{empty}</p>
        );
      }}
    </Load>
  );
}

export function PayHome() {
  const q = useGet('/pay');
  const r = useRefresh();
  const act = useAction(
    (x: [string, string]) =>
      x[1] === 'card' ? del(`/pay/memberships/${x[0]}/card`) : post(`/pay/memberships/${x[0]}/${x[1]}`),
    { done: 'Done.', then: () => r('/pay') },
  );
  return (
    <>
      <Head
        title="Same Set Wallet"
        intro="Plans, purchases and receipts. Your concerts and autographs stay in your concert wallet."
        help="payment-methods"
      />
      <Load q={q}>
        {(d) => (
          <div className="space-y-8">
            <Panel title="Your plans">
              {d.memberships.length ? (
                <ul className="border-b border-line">
                  {d.memberships.map((m: any) => (
                    <li key={m.id} className="border-t border-line py-4">
                      <div className="flex flex-wrap items-baseline justify-between gap-3">
                        <span className="font-semibold">{m.title}</span>
                        <Status
                          v={
                            {
                              active: 'Active',
                              past_due: 'Payment failed, still active',
                              cancelled: 'Will end',
                              ended: 'Ended',
                            }[m.status as string] ?? m.status
                          }
                          good={m.status === 'active'}
                          bad={m.status === 'past_due'}
                        />
                      </div>
                      <p className="mt-1 text-dim">
                        {m.status === 'ended'
                          ? `Ended ${fmtDate(m.endsAt)}.`
                          : m.endsAt.startsWith('9999')
                            ? 'Does not end.'
                            : m.status === 'past_due'
                              ? `Your card was declined. We try again on ${fmtDate(m.renewAt)}.`
                              : m.autoRenew
                                ? `Renews on ${fmtDate(m.renewAt)} with ${m.cardLabel}.`
                                : `Lasts until ${fmtDate(m.endsAt)} and does not renew.`}
                      </p>
                      {m.status !== 'ended' && (
                        <div className="mt-3 flex flex-wrap gap-3">
                          {m.autoRenew ? (
                            <Button busy={act.isPending} onClick={() => act.mutate([m.id, 'cancel'])}>
                              Stop renewing
                            </Button>
                          ) : (
                            m.cardLabel && (
                              <Button busy={act.isPending} onClick={() => act.mutate([m.id, 'resume'])}>
                                Renew again
                              </Button>
                            )
                          )}
                          {m.cardLabel && (
                            <Button kind="bad" busy={act.isPending} onClick={() => act.mutate([m.id, 'card'])}>
                              Forget {m.cardLabel}
                            </Button>
                          )}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p>You are on the free plan. Your concert wallet, autographs, matching and messages are free.</p>
              )}
              <h3 className="mb-3 mt-7">Plans you can choose</h3>
              <Offers kind={['membership', 'artist_plan']} empty="No paid plans are offered right now." />
            </Panel>
            {d.bought.length > 0 && (
              <Panel title="What you own">
                <ul className="border-b border-line">
                  {d.bought.map((b: any) => (
                    <li
                      key={b.id}
                      className="flex flex-wrap items-center justify-between gap-5 border-t border-line py-4"
                    >
                      <span>
                        <span className="font-semibold">{b.title}</span>
                        <span className="block text-dim">
                          {KIND[b.kind]}
                          {!b.active ? ', refunded' : b.usedAt ? `, used ${fmtTime(b.usedAt)}` : ''}
                        </span>
                        {b.kind === 'course' && b.active && (
                          <Link className="link" to={`/app/academy/c/${b.unlocks}`}>
                            Open the course
                          </Link>
                        )}
                      </span>
                      {b.pass && !b.usedAt && (
                        <span className="text-center">
                          <span className="inline-block rounded-xl bg-white p-3">
                            <Qr value={b.pass} label={`Entry pass for ${b.title}`} size={132} />
                          </span>
                          <code className="mt-1 block">{b.pass}</code>
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
            <Panel title="Other things to buy">
              <Offers kind={['course', 'asset_pack', 'event_entry']} empty="Nothing else is for sale right now." />
            </Panel>
            <Panel title="Ways to pay">
              <ul className="space-y-4">
                {d.ready.map((p: any) => {
                  const i = PAY_PROVIDERS[p.id as PayProvider];
                  return (
                    <li key={p.id} className="grid gap-x-6 sm:grid-cols-[14rem_1fr]">
                      <span>
                        <span className="font-semibold">{i.label}</span>
                        <span className={`block ${p.ready ? 'text-good' : 'text-dim'}`}>
                          {p.ready ? 'Ready' : 'Not set up yet'}
                        </span>
                      </span>
                      <span className="text-dim">
                        {i.about} {i.limits}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </Panel>
            <Panel title="Payments and receipts">
              {d.payments.length ? (
                <ul className="border-b border-line">
                  {d.payments.map((p: any) => (
                    <li key={p.id} className="border-t border-line">
                      <Link
                        to={`/app/pay/p/${p.id}`}
                        className="flex flex-wrap items-baseline justify-between gap-x-5 py-3.5"
                      >
                        <span>
                          <span className="font-semibold">{p.title}</span>
                          <span className="block text-dim">
                            {fmtDate(p.at)}, {p.number}
                            {p.renewal && ', renewal'}
                          </span>
                        </span>
                        <span className="text-right">
                          <span className="block font-semibold tabular-nums">{money(p.amount, p.currency)}</span>
                          <State s={p.state} refunded={p.refunded} amount={p.amount} />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-dim">You have not paid for anything.</p>
              )}
            </Panel>
          </div>
        )}
      </Load>
    </>
  );
}
/** Watches one payment. It says "paid" only after our server has heard it from the provider. */
export function PaymentPage() {
  const { id } = useParams();
  const first = useGet(`/pay/payments/${id}`);
  const waits = ['created', 'pending'].includes(first.data?.state);
  const q = useGet(`/pay/payments/${id}`, { refetchInterval: waits ? 4000 : undefined });
  const state = q.data?.state;
  const r = useRefresh();
  useEffect(() => {
    if (state === 'succeeded') void r('/pay', '/academy', '/sounds');
  }, [state]);
  return (
    <div className="mx-auto max-w-xl">
      <Load q={q}>
        {(p) => {
          const mpesa = p.provider === 'mpesa',
            wait = ['created', 'pending'].includes(p.state);
          return (
            <>
              <InPhase
                state={wait ? 'busy' : p.state === 'succeeded' ? 'good' : 'bad'}
                total={p.state === 'succeeded' ? 1 : 0}
                done={1}
              />
              <div className="mt-6 text-center" role="status">
                <h1>
                  {wait
                    ? mpesa
                      ? 'Check your phone'
                      : 'Waiting for the provider'
                    : p.state === 'succeeded'
                      ? 'Paid'
                      : p.state === 'expired'
                        ? 'Not completed in time'
                        : 'Not paid'}
                </h1>
                <p className="mx-auto mt-3 max-w-[46ch] text-dim">
                  {wait
                    ? mpesa
                      ? 'Enter your M-Pesa PIN in the message on your phone. This page updates when Safaricom confirms it.'
                      : `We are asking ${PAY_PROVIDERS[p.provider as PayProvider].company} for the result. You can leave this page. We will notify you.`
                    : p.state === 'succeeded'
                      ? `${PAY_PROVIDERS[p.provider as PayProvider].company} confirmed the payment.`
                      : (p.reason ?? 'Nothing was taken.')}
                </p>
              </div>
              {p.redirect && (
                <div className="mt-6 text-center">
                  <a className="btn btn-side" href={p.redirect}>
                    Go back to the payment page
                  </a>
                </div>
              )}
              <Panel title={p.state === 'succeeded' ? 'Receipt' : 'Details'} className="mt-8">
                <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2.5">
                  {[
                    ['For', p.title],
                    ['Amount', money(p.amount, p.currency)],
                    [
                      'Paid with',
                      `${PAY_PROVIDERS[p.provider as PayProvider].company}${p.channel && p.channel !== p.provider ? `, ${words(p.channel)}` : ''}`,
                    ],
                    ['Our number', p.number],
                    ['Provider’s number', p.receipt],
                    ['Started', fmtTime(p.at)],
                    ['Confirmed', p.paidAt && fmtTime(p.paidAt)],
                  ].map(
                    ([k, v]) =>
                      v && (
                        <div key={k} className="contents">
                          <dt className="text-dim">{k}</dt>
                          <dd className="text-right font-medium [overflow-wrap:anywhere]">{v}</dd>
                        </div>
                      ),
                  )}
                </dl>
                {p.refunds.map((r: any) => (
                  <p key={r.id} className="mt-4 border-t border-line pt-4">
                    Refund of {money(r.amount, p.currency)}:{' '}
                    <span className="font-semibold">
                      {
                        {
                          requested: 'asked for',
                          processing: 'on its way',
                          manual: 'being sent by our team',
                          succeeded: 'sent',
                          failed: 'could not be sent. We are looking into it',
                        }[r.status as string]
                      }
                    </span>
                  </p>
                ))}
              </Panel>
              <div className="no-print mt-6 flex flex-wrap justify-center gap-3">
                <Link className="btn btn-main" to="/app/pay">
                  Same Set Wallet
                </Link>
                {p.state === 'succeeded' && <Button onClick={() => print()}>Print receipt</Button>}
                <Link className="btn btn-side" to={p.state === 'succeeded' ? '/app/support' : '/help/troubleshooting'}>
                  Get help
                </Link>
              </div>
            </>
          );
        }}
      </Load>
    </div>
  );
}

// ---- artists ----
export function StudioEarnings() {
  const { aid } = useParams();
  const q = useGet(`/studio/${aid}/earnings`);
  const r = useRefresh();
  const [kind, setKind] = useState('mpesa'),
    [name, setName] = useState(''),
    [to, setTo] = useState('');
  const save = useAction(
    () => put(`/studio/${aid}/payout-method`, { kind, name, ...(kind === 'mpesa' ? { phone: to } : { email: to }) }),
    { done: 'Payout details saved.', then: () => (setTo(''), r(`/studio/${aid}/earnings`)) },
  );
  const ask = useAction((currency: string) => post(`/studio/${aid}/payouts`, { currency }), {
    done: 'Payout requested. Our finance team sends it and records the reference here.',
    then: () => r(`/studio/${aid}/earnings`),
  });
  return (
    <>
      <Head
        title="Earnings"
        intro="Your share of what fans buy from you. Each sale is held for 14 days in case of a refund."
        help="artist-payouts"
      />
      <Load q={q}>
        {(d) => (
          <div className="space-y-8">
            {Object.entries(d.totals as Record<string, any>).map(([c, t]) => (
              <Panel key={c} title={c}>
                <div className="grid grid-cols-2 gap-5 sm:grid-cols-4">
                  <Stat n={money(t.held, c)} label="held" />
                  <Stat n={money(t.available, c)} label="ready" />
                  <Stat n={money(t.requested, c)} label="being paid" />
                  <Stat n={money(t.paid, c)} label="paid" />
                </div>
                <Button
                  kind="main"
                  className="mt-5"
                  disabled={!d.method || t.available <= 0}
                  busy={ask.isPending}
                  onClick={() => ask.mutate(c)}
                >
                  Ask for a payout
                </Button>
              </Panel>
            ))}
            {!d.earnings.length && (
              <Empty title="No sales yet">When something with your share is sold, each sale is listed here.</Empty>
            )}
            <Panel title="Where your money goes">
              <p className="mb-5">
                {d.method ? `Now: ${d.method.label}.` : 'Nothing saved yet.'} For your safety you must have signed in
                within the last hour to change this.
              </p>
              <Form on={() => save.mutate()}>
                <div className="grid gap-5 sm:grid-cols-3">
                  <Select
                    label="Method"
                    value={kind}
                    on={(x) => (setKind(x), setTo(''))}
                    options={[
                      ['mpesa', 'M-Pesa (KES)'],
                      ['payoneer', 'Payoneer'],
                      ['paypal', 'PayPal'],
                    ]}
                  />
                  <Text label="Name on the account" value={name} on={setName} required max={120} />
                  <Text
                    label={kind === 'mpesa' ? 'M-Pesa number' : 'Account email'}
                    type={kind === 'mpesa' ? 'tel' : 'email'}
                    value={to}
                    on={setTo}
                    required
                  />
                </div>
                <Button type="submit" busy={save.isPending}>
                  Save details
                </Button>
              </Form>
            </Panel>
            {d.payouts.length > 0 && (
              <Panel title="Payouts">
                <ul className="border-b border-line">
                  {d.payouts.map((p: any) => (
                    <li key={p.id} className="flex flex-wrap justify-between gap-3 border-t border-line py-3">
                      <span>
                        {fmtDate(p.at)}, {p.method}
                        {p.reference && <span className="block text-dim">{p.reference}</span>}
                      </span>
                      <span className="text-right">
                        <span className="font-semibold tabular-nums">{money(p.amount, p.currency)}</span>
                        <span className="block">{words(p.status)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
            {d.earnings.length > 0 && (
              <Panel title="Sales">
                <ul className="border-b border-line">
                  {d.earnings.map((e: any) => (
                    <li key={e.id} className="flex flex-wrap justify-between gap-3 border-t border-line py-3">
                      <span>
                        {e.title}
                        <span className="block text-dim">{fmtDate(e.at)}</span>
                      </span>
                      <span className="text-right">
                        <span className="font-semibold tabular-nums">{money(e.amount, e.currency)}</span>
                        <span className="block text-dim">
                          {e.status === 'held' ? `Held until ${fmtDate(e.availableAt)}` : words(e.status)}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
          </div>
        )}
      </Load>
    </>
  );
}

// ---- finance team ----
const useMe = () => useOutletContext<Me>();
export function Finance() {
  const me = useMe();
  const q = useGet('/staff/finance');
  const [state, setState] = useState('all');
  const pays = useGet(`/staff/finance/payments?state=${state}`),
    refunds = useGet('/staff/finance/refunds'),
    payouts = useGet('/staff/finance/payouts');
  const r = useRefresh();
  const again = () => r('/staff/finance');
  const [refund, setRefund] = useState<any>(null),
    [ask, setAsk] = useState<{
      title: string;
      label: string;
      action: string;
      bad?: boolean;
      run: (n: string) => Promise<unknown>;
    } | null>(null),
    [show, setShow] = useState<any>(null);
  const can = (p: string) => (me.permissions as string[]).includes(p);
  const rec = useAction(() => post('/staff/finance/reconcile', { days: 7 }), {
    done: (x: any) => `${x.checked} payments compared. ${x.diffs.length} differences.`,
    then: again,
  });
  const check = useAction((id: string) => post(`/staff/finance/payments/${id}/check`), {
    done: (x: any) => `The provider says: ${STATE[x.state]?.toLowerCase()}.`,
    then: again,
  });
  const csv = useAction(() => download('/staff/finance/payments?format=csv', 'payments.csv'));
  const details = useAction((id: string) => post(`/staff/finance/payouts/${id}/details`), { then: setShow });
  return (
    <>
      <Head
        title="Payments"
        intro="Everything here comes from confirmed provider answers. Set prices under Plans and prices."
        help="finance-handbook"
      >
        <Button busy={csv.isPending} onClick={() => csv.mutate()}>
          Export
        </Button>
        {can('finance.refund') && (
          <Button busy={rec.isPending} onClick={() => rec.mutate()}>
            Compare last 7 days
          </Button>
        )}
      </Head>
      <Load q={q}>
        {(d) => (
          <div className="space-y-8">
            <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
              {Object.entries(d.totals as Record<string, any>).map(([c, t]) => (
                <Stat key={c} n={money(t.taken - t.refunded, c)} label={`${c} in 30 days, after refunds`} />
              ))}
              <Stat n={d.pending} label="waiting" />
              <Stat n={d.members} label="paid plans" />
              <Stat n={d.pastDue} label="renewals failing" />
            </div>
            <Panel title="Providers">
              <ul className="grid gap-2 sm:grid-cols-3">
                {d.ready.map((p: any) => (
                  <li key={p.id}>
                    {PAY_PROVIDERS[p.id as PayProvider].company}:{' '}
                    <Status v={p.ready ? 'Keys present' : 'Not set up'} good={p.ready} />
                  </li>
                ))}
              </ul>
            </Panel>
            <Panel title="Needs a person">
              {d.alerts.length ? (
                <ul className="border-b border-line">
                  {d.alerts.map((a: any) => (
                    <li
                      key={a.id}
                      className="flex flex-wrap items-center justify-between gap-4 border-t border-line py-3"
                    >
                      <span className="min-w-0 flex-1 basis-60">
                        <span className="font-semibold">{words(a.kind)}</span>
                        <span className="block text-dim">
                          {a.detail} {fmtTime(a.at)}
                        </span>
                      </span>
                      {can('finance.refund') && (
                        <Button
                          onClick={() =>
                            setAsk({
                              title: 'Close this alert',
                              label: 'What did you find?',
                              action: 'Close alert',
                              run: (note) => post(`/staff/finance/alerts/${a.id}/close`, { note }),
                            })
                          }
                        >
                          Close
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-dim">No open alerts.</p>
              )}
            </Panel>
          </div>
        )}
      </Load>
      <section className="mt-10">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
          <h2>Payments</h2>
          <div className="w-52">
            <Select
              label="State"
              value={state}
              on={setState}
              options={[['all', 'All'], ...Object.entries(STATE).slice(1)] as [string, string][]}
            />
          </div>
        </div>
        <Load q={pays}>
          {(l) =>
            l.length ? (
              <div className="panel overflow-x-auto">
                <table className="data w-full">
                  <thead>
                    <tr>
                      {['Number', 'Member', 'For', 'Amount', 'Provider', 'State', ''].map((h, i) => (
                        <th key={i}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {l.map((p: any) => (
                      <tr key={p.id}>
                        <td>
                          {p.number}
                          <span className="block text-dim">{fmtTime(p.at)}</span>
                        </td>
                        <td>@{p.handle}</td>
                        <td>{p.title}</td>
                        <td className="whitespace-nowrap tabular-nums">{money(p.amount, p.currency)}</td>
                        <td>{PAY_PROVIDERS[p.provider as PayProvider].company}</td>
                        <td>
                          <State s={p.state} refunded={p.refunded} amount={p.amount} />
                        </td>
                        <td>
                          {p.state === 'succeeded' && p.refunded < p.amount && can('finance.refund') ? (
                            <Button onClick={() => setRefund(p)}>Refund</Button>
                          ) : (
                            p.state === 'pending' && (
                              <Button busy={check.isPending} onClick={() => check.mutate(p.id)}>
                                Ask again
                              </Button>
                            )
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty title="No payments" />
            )
          }
        </Load>
      </section>
      <div className="mt-10 grid gap-8 lg:grid-cols-2">
        <Panel title="Refunds">
          <Load q={refunds}>
            {(l) =>
              l.length ? (
                <ul className="border-b border-line">
                  {l.map((x: any) => (
                    <li
                      key={x.id}
                      className="flex flex-wrap items-center justify-between gap-3 border-t border-line py-3"
                    >
                      <span>
                        {x.title}, {money(x.amount, x.currency)}
                        <span className="block text-dim">
                          {x.status === 'manual' ? 'Send it in the M-Pesa portal, then record it' : words(x.status)}.{' '}
                          {x.reason}
                        </span>
                      </span>
                      {x.status === 'manual' && can('finance.refund') && (
                        <Button
                          onClick={() =>
                            setAsk({
                              title: 'Record the M-Pesa refund',
                              label: 'M-Pesa transaction code',
                              action: 'Record it',
                              run: (reference) => post(`/staff/finance/refunds/${x.id}/sent`, { reference }),
                            })
                          }
                        >
                          I sent it
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-dim">No refunds.</p>
              )
            }
          </Load>
        </Panel>
        <Panel title="Artist payouts">
          <Load q={payouts}>
            {(l) =>
              l.length ? (
                <ul className="border-b border-line">
                  {l.map((x: any) => (
                    <li key={x.id} className="border-t border-line py-3">
                      <span className="flex justify-between gap-3">
                        <span>
                          {x.artistName}
                          <span className="block text-dim">
                            {x.method}. {words(x.status)}
                          </span>
                        </span>
                        <span className="font-semibold tabular-nums">{money(x.amount, x.currency)}</span>
                      </span>
                      {x.status === 'requested' && can('finance.payout') && (
                        <span className="mt-2 flex flex-wrap gap-2">
                          <Button busy={details.isPending} onClick={() => details.mutate(x.id)}>
                            Show details
                          </Button>
                          <Button
                            kind="main"
                            onClick={() =>
                              setAsk({
                                title: 'Mark as paid',
                                label: 'Reference from the provider',
                                action: 'Mark as paid',
                                run: (reference) => post(`/staff/finance/payouts/${x.id}/paid`, { reference }),
                              })
                            }
                          >
                            I paid it
                          </Button>
                          <Button
                            kind="bad"
                            onClick={() =>
                              setAsk({
                                title: 'Do not pay',
                                label: 'Reason, shown to the artist',
                                action: 'Reject',
                                bad: true,
                                run: (reference) => post(`/staff/finance/payouts/${x.id}/reject`, { reference }),
                              })
                            }
                          >
                            Reject
                          </Button>
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-dim">No payouts.</p>
              )
            }
          </Load>
        </Panel>
      </div>
      {refund && <Refund p={refund} close={() => (setRefund(null), void again())} />}
      {ask && <Reason {...ask} close={() => (setAsk(null), void again())} />}
      {show && (
        <Modal title="Payout details" close={() => setShow(null)}>
          <p className="mb-4 text-dim">Opening these was written to the audit log.</p>
          <dl className="space-y-2">
            {Object.entries(show as Record<string, string>).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4">
                <dt className="text-dim">{words(k)}</dt>
                <dd className="font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
        </Modal>
      )}
    </>
  );
}
function Refund({ p, close }: { p: any; close: () => void }) {
  const left = (p.amount - p.refunded) / 100;
  const [amount, set] = useState(String(left)),
    [reason, setReason] = useState('');
  const a = useAction(
    () => post(`/staff/finance/payments/${p.id}/refund`, { amount: Math.round(Number(amount) * 100), reason }),
    {
      done: (x: any) =>
        x.status === 'manual' ? 'Recorded. Now send it in the M-Pesa portal.' : 'The provider has the refund.',
      then: close,
    },
  );
  return (
    <Modal title={`Refund ${p.number}`} close={close}>
      <Form on={() => a.mutate()}>
        <Field
          label={`Amount in ${p.currency}`}
          help={`At most ${money(p.amount - p.refunded, p.currency)}. A full refund also removes access.`}
        >
          {(id) => (
            <input
              id={id}
              className="field"
              type="number"
              step="0.01"
              min="0.01"
              max={left}
              required
              value={amount}
              onChange={(e) => set(e.target.value)}
            />
          )}
        </Field>
        <Text label="Reason" value={reason} on={setReason} required max={200} />
        <div className="flex justify-end gap-3">
          <Button onClick={close}>Cancel</Button>
          <Button type="submit" kind="bad" busy={a.isPending}>
            Refund
          </Button>
        </div>
      </Form>
    </Modal>
  );
}
export function MusicHealth() {
  const q = useGet('/staff/music');
  return (
    <>
      <Head
        title="Music connections"
        intro="Shows whether syncing works. It never shows what anyone listens to."
        help="admin-handbook"
      />
      <Load q={q}>
        {(d) => (
          <div className="space-y-8">
            <div className="panel overflow-x-auto">
              <table className="data w-full">
                <thead>
                  <tr>
                    {['Service', 'Keys', 'Connected', 'Ended'].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {d.providers.map((p: any) => (
                    <tr key={p.id}>
                      <td>{p.label}</td>
                      <td>
                        <Status v={p.configured ? 'Present' : 'Not set up'} good={p.configured} />
                      </td>
                      <td className="tabular-nums">{p.connected}</td>
                      <td className="tabular-nums">{p.expired}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Panel title="Sync problems">
              {d.failures.length ? (
                <ul className="border-b border-line">
                  {d.failures.map((f: any) => (
                    <li key={f.id} className="border-t border-line py-3">
                      @{f.handle ?? 'former member'}, {words(f.provider)}: {f.error}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-dim">Every connection synced without a problem.</p>
              )}
            </Panel>
            <Panel title="Consent changes">
              {d.consent.length ? (
                <ul className="border-b border-line">
                  {d.consent.map((c: any) => (
                    <li key={c.id} className="flex justify-between gap-4 border-t border-line py-2.5">
                      <span>
                        {{
                          'match.service': 'Compare connected music',
                          'match.history': 'Compare history files',
                          'match.communities': 'Compare communities',
                        }[c.purpose as string] ?? c.purpose}
                        : {c.granted ? 'allowed' : 'withdrawn'}
                      </span>
                      <span className="text-dim">{fmtTime(c.at)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-dim">Nobody has changed a music consent yet.</p>
              )}
            </Panel>
          </div>
        )}
      </Load>
    </>
  );
}
