import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate, useOutletContext, useParams, useSearchParams } from 'react-router';
import {
  AI_ROLES,
  AUTHENTICITY,
  RESOURCES,
  STAFF_ROLES,
  TRIGGERS,
  type AiRole,
  type Field as F,
  type Resource,
  type StaffPermission,
} from '@same-set/core';
import { download, fmtDate, fmtTime, get, patch, post, put, upload, useGet, useRefresh, words, type Me } from '../lib';
import {
  Button,
  Check,
  Empty,
  Field,
  Form,
  Head,
  Load,
  Markdown,
  Modal,
  Panel,
  Photo,
  Reason,
  Select,
  Stat,
  Tabs,
  TagInput,
  Text,
  useAction,
} from '../ui';

const useMe = () => useOutletContext<Me>();
const NAV: [string, string, StaffPermission][] = [
  ['/admin', 'Overview', 'analytics.read'],
  ['/admin/verification', 'Artist verification', 'artists.verify'],
  ['/admin/autographs', 'Autographs', 'autographs.oversee'],
  ['/admin/r/events', 'Events', 'events.manage'],
  ['/admin/r/venues', 'Venues', 'events.manage'],
  ['/admin/moderation', 'Moderation', 'moderation.act'],
  ['/admin/r/tickets', 'Support', 'tickets.manage'],
  ['/admin/r/crm', 'Relationships', 'crm.read'],
  ['/admin/r/content', 'Content', 'content.edit'],
  ['/admin/media', 'Media library', 'media.manage'],
  ['/admin/r/campaigns', 'Campaigns', 'campaigns.manage'],
  ['/admin/r/calendar', 'Marketing calendar', 'campaigns.manage'],
  ['/admin/ai', 'AI marketing team', 'ai.marketing'],
  ['/admin/r/automations', 'Automations', 'automations.manage'],
  ['/admin/runs', 'Automation runs', 'automations.manage'],
  ['/admin/academy', 'Teaching', 'academy.teach'],
  ['/admin/academy/courses', 'Curriculum', 'academy.edit'],
  ['/admin/academy/certificates', 'Certificates', 'academy.certify'],
  ['/admin/academy/results', 'Academy results', 'academy.analytics'],
  ['/admin/r/sounds', 'Sound records', 'academy.edit'],
  ['/admin/academy/sound', 'Add a sound', 'academy.edit'],
  ['/admin/finance', 'Payments', 'finance.read'],
  ['/admin/r/offers', 'Plans and prices', 'finance.plans'],
  ['/admin/music', 'Music connections', 'music.manage'],
  ['/admin/people', 'People and roles', 'users.read'],
  ['/admin/audit', 'Audit log', 'audit.read'],
];
export function AdminShell() {
  const me = useMe();
  const go = useNavigate();
  const mine = NAV.filter((n) => me.permissions.includes(n[2]));
  if (!mine.length) return <Empty title="This area is for the Same Set team" />;
  return (
    <>
      <nav aria-label="Admin" className="mb-8 border-b border-line pb-4">
        <select
          aria-label="Admin section"
          className="field xl:hidden"
          value={mine.find((n) => n[0] === location.pathname)?.[0] ?? ''}
          onChange={(e) => go(e.target.value)}
        >
          <option value="" disabled>
            Choose a section
          </option>
          {mine.map(([to, l]) => (
            <option key={to} value={to}>
              {l}
            </option>
          ))}
        </select>
        <div className="hidden flex-wrap gap-x-5 gap-y-1 xl:flex">
          {mine.map(([to, l]) => (
            <NavLink
              key={to}
              to={to}
              end
              className={({ isActive }) =>
                `py-1.5 font-medium ${isActive ? 'underline decoration-2 underline-offset-8' : 'text-dim hover:text-ink'}`
              }
            >
              {l}
            </NavLink>
          ))}
        </div>
      </nav>
      <Outlet context={me} />
    </>
  );
}

export function AdminHome() {
  const me = useMe();
  const allowed = me.permissions.includes('analytics.read');
  const q = useGet(allowed ? '/staff/analytics' : null);
  if (!allowed)
    return (
      <Head
        title="Admin"
        intro={`You are signed in as ${me.staffRoles.map((r) => STAFF_ROLES[r as keyof typeof STAFF_ROLES].label).join(', ')}. Choose a section above.`}
        help="admin-handbook"
      />
    );
  const L: Record<string, string> = {
    fans: 'members',
    newFans30d: 'joined in 30 days',
    discoverable: 'open to matching',
    verifiedArtists: 'verified artists',
    pendingApplications: 'applications waiting',
    walletCards: 'wallet cards',
    stationVerified: 'verified attendances',
    autographs: 'autographs',
    autographs30d: 'autographs in 30 days',
    revoked: 'revoked',
    connections: 'connections',
    posts: 'posts',
    publishedEvents: 'published events',
    openTickets: 'open tickets',
    openReports: 'open reports',
    campaigns: 'campaigns',
    deadRuns: 'failed automations',
  };
  return (
    <>
      <Head
        title="Overview"
        intro="Counted from stored records just now. Nothing here is estimated."
        help="admin-handbook"
      />
      <Load q={q}>
        {(d) => {
          const max = Math.max(1, ...d.registrations.map((r: any) => r.n));
          return (
            <>
              <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3 lg:grid-cols-4">
                {Object.entries(d.totals).map(([k, n]) => (
                  <Stat key={k} n={(n as number).toLocaleString()} label={L[k] ?? k} />
                ))}
              </div>
              <Panel title="New members, last 30 days" className="mt-10">
                <svg
                  viewBox="0 0 600 150"
                  role="img"
                  aria-label={`New members per day, highest ${max}`}
                  className="w-full"
                >
                  <line x1="0" x2="600" y1="120" y2="120" stroke="var(--line)" />
                  {d.registrations.map((r: any, i: number) => (
                    <rect
                      key={r.date}
                      x={i * 20 + 3}
                      width="14"
                      rx="3"
                      y={120 - (r.n / max) * 100}
                      height={(r.n / max) * 100}
                      fill="var(--blue)"
                    >
                      <title>{`${fmtDate(r.date)}: ${r.n}`}</title>
                    </rect>
                  ))}
                  <text x="0" y="142" fill="var(--dim)" fontSize="13">
                    {fmtDate(d.registrations[0].date, { day: 'numeric', month: 'short' })}
                  </text>
                  <text x="600" y="142" textAnchor="end" fill="var(--dim)" fontSize="13">
                    Today
                  </text>
                  <text x="0" y="12" fill="var(--dim)" fontSize="13">
                    Highest day: {max === 1 && !d.registrations.some((r: any) => r.n) ? 0 : max}
                  </text>
                </svg>
              </Panel>
              <p className="mt-6 text-dim">
                AI this month: {d.ai.calls} calls, ${Number(d.ai.usd).toFixed(2)}.
              </p>
            </>
          );
        }}
      </Load>
    </>
  );
}

// ---- generic records: CRM, content, campaigns, calendar, events, venues, support, automations ----
const show = (f: F, v: any) =>
  v == null || v === ''
    ? ''
    : f.type === 'bool'
      ? v
        ? 'Yes'
        : 'No'
      : f.type === 'date'
        ? fmtDate(v, { day: 'numeric', month: 'short', year: 'numeric' })
        : f.name === 'trigger'
          ? TRIGGERS[v as keyof typeof TRIGGERS]
          : f.type === 'select' && f.name !== 'platform'
            ? words(v)
            : String(v);
export function Records() {
  const { res } = useParams();
  const r = RESOURCES[res ?? ''];
  return r ? <List key={r.key} r={r} /> : <Empty title="Unknown section" />;
}
function List({ r }: { r: Resource }) {
  const me = useMe();
  const [sp, setSp] = useSearchParams();
  const [q, setQ] = useState(sp.get('q') ?? '');
  const [more, setMore] = useState<any[]>([]),
    [next, setNext] = useState<string | null>(null),
    [edit, setEdit] = useState<string | 'new' | null>(null);
  const filters = r.fields.filter((f) => f.filter);
  const fk = filters.find((f) => sp.get(f.name))?.name;
  const qs = new URLSearchParams(sp);
  const base = `/staff/r/${r.key}`;
  const d = useGet(`${base}?${qs}`);
  const refresh = useRefresh();
  useEffect(() => {
    setMore([]);
    setNext(d.data?.next ?? null);
  }, [d.data]);
  useEffect(() => {
    const t = setTimeout(() => {
      if ((sp.get('q') ?? '') !== q) upd('q', q);
    }, 350);
    return () => clearTimeout(t);
  }, [q]);
  const upd = (k: string, v: string, only?: boolean) => {
    const n = new URLSearchParams(sp);
    if (only) filters.forEach((f) => n.delete(f.name));
    if (v) n.set(k, v);
    else n.delete(k);
    setSp(n, { replace: true });
  };
  const load = useAction(() => get(`${base}?${qs}&after=${encodeURIComponent(next!)}`), {
    then: (x) => {
      setMore([...more, ...x.items]);
      setNext(x.next);
    },
  });
  const exp = useAction((f: string) => download(`${base}?${qs}&format=${f}`, `${r.key}.${f}`));
  const inst = useAction(() => post(`/staff/${r.key}/install`), {
    done: (x) => (x.added ? `${x.added} added.` : 'Everything is already installed.'),
    then: () => refresh('/staff/r'),
  });
  const cols = r.fields.filter((f) => f.table);
  const write = me.permissions.includes(r.write);
  const [imp, setImp] = useState(false);
  return (
    <>
      <Head
        title={r.label}
        intro={r.about}
        help={
          {
            crm: 'crm',
            content: 'cms',
            campaigns: 'campaigns',
            calendar: 'marketing-calendar',
            automations: 'automations',
            tickets: 'moderation-and-support',
          }[r.key]
        }
      >
        {(r.key === 'calendar' || r.key === 'automations') && write && (
          <Button busy={inst.isPending} onClick={() => inst.mutate()}>
            {r.key === 'calendar' ? 'Load the 26-week plan' : 'Install standard set'}
          </Button>
        )}
        {r.key === 'events' && <Button onClick={() => setImp(true)}>Import from partner</Button>}
        {me.permissions.includes(r.export) && (
          <Button busy={exp.isPending} onClick={() => exp.mutate('csv')}>
            Export CSV
          </Button>
        )}
        {r.key === 'calendar' && <Button onClick={() => exp.mutate('ics')}>Export to calendar</Button>}
        {write && (
          <Button kind="main" onClick={() => setEdit('new')}>
            New {r.one}
          </Button>
        )}
      </Head>
      <div className="mb-5 flex flex-wrap gap-3">
        <input
          aria-label={`Search ${r.label.toLowerCase()}`}
          placeholder="Search"
          className="field sm:!w-60"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select
          aria-label="Filter by"
          className="field sm:!w-64"
          value={fk ? `${fk}:${sp.get(fk)}` : ''}
          onChange={(e) => {
            const [k, ...v] = e.target.value.split(':');
            upd(k || '_', v.join(':'), true);
          }}
        >
          <option value="">No filter</option>
          {filters.map((f) => (
            <optgroup key={f.name} label={f.label}>
              {(f.options ?? Array.from({ length: 26 }, (_, i) => String(i + 1))).map((o) => (
                <option key={o} value={`${f.name}:${o}`}>
                  {f.type === 'number' ? `${f.label} ${o}` : show(f, o)}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <select
          aria-label="Order"
          className="field sm:!w-44"
          value={sp.get('dir') ?? ''}
          onChange={(e) => upd('dir', e.target.value)}
        >
          <option value="">{r.orderBy ? 'Earliest first' : 'Latest first'}</option>
          <option value={r.orderBy ? 'desc' : 'asc'}>{r.orderBy ? 'Latest first' : 'Oldest first'}</option>
        </select>
        <select
          aria-label="Archive"
          className="field sm:!w-40"
          value={sp.get('archived') ?? ''}
          onChange={(e) => upd('archived', e.target.value)}
        >
          <option value="">Current</option>
          <option value="1">Archived</option>
        </select>
      </div>
      <Load q={d}>
        {(x) =>
          x.items.length ? (
            <>
              <div className="panel relative overflow-x-auto">
                <table className="data w-full">
                  <thead>
                    <tr>
                      {cols.map((c) => (
                        <th key={c.name} scope="col">
                          {c.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[...x.items, ...more].map((i: any) => (
                      <tr key={i.id} className="hover:bg-raise">
                        {cols.map((c) => (
                          <td key={c.name}>
                            {c.name === r.titleField ? (
                              <button className="link text-left font-semibold" onClick={() => setEdit(i.id)}>
                                {i[c.name]}
                              </button>
                            ) : (
                              show(c, i[c.name])
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {next && (
                <div className="mt-5 text-center">
                  <Button busy={load.isPending} onClick={() => load.mutate()}>
                    Show more
                  </Button>
                </div>
              )}
            </>
          ) : (
            <Empty
              title={
                sp.size
                  ? 'Nothing matches'
                  : `No ${r.key === 'tickets' ? 'tickets' : r.key === 'content' ? 'entries' : r.key === 'calendar' ? 'entries' : r.label.toLowerCase()} yet`
              }
            >
              {sp.size
                ? 'Clear the search or filter to see everything.'
                : `Create the first ${r.one}, or wait for the platform to add one.`}
            </Empty>
          )
        }
      </Load>
      {edit && <Record r={r} id={edit} write={write} close={() => setEdit(null)} />}
      {imp && <Import close={() => setImp(false)} />}
    </>
  );
}
function Import({ close }: { close: () => void }) {
  const [k, s] = useState(''),
    [c, sc] = useState('');
  const r = useRefresh();
  const a = useAction(
    () => post('/staff/events/import', { keyword: k, ...(c ? { countryCode: c.toUpperCase() } : {}) }),
    {
      done: (x) => `${x.added} events added as drafts.`,
      then: async () => {
        await r('/staff/r/events');
        close();
      },
    },
  );
  return (
    <Modal title="Import from Ticketmaster" close={close}>
      <Form on={() => a.mutate()}>
        <p className="text-dim">Imported events stay drafts until someone publishes them.</p>
        <Text label="Artist or keyword" value={k} on={s} required />
        <Text label="Country code (optional)" placeholder="KE" max={2} value={c} on={sc} />
        <Button type="submit" kind="main" busy={a.isPending}>
          Import
        </Button>
      </Form>
    </Modal>
  );
}
function Record({ r, id, write, close }: { r: Resource; id: string; write: boolean; close: () => void }) {
  const q = useGet(id === 'new' ? null : `/staff/r/${r.key}/${id}`);
  return (
    <Modal title={id === 'new' ? `New ${r.one}` : (q.data?.[r.titleField] ?? 'Loading')} close={close} wide>
      {id === 'new' ? (
        <Edit r={r} write close={close} />
      ) : (
        <Load q={q}>{(d) => <Edit key={d.updatedAt} r={r} cur={d} write={write} close={close} />}</Load>
      )}
    </Modal>
  );
}
function Edit({ r, cur, write, close }: { r: Resource; cur?: any; write: boolean; close: () => void }) {
  const me = useMe();
  const [v, set] = useState<Record<string, any>>(() =>
    Object.fromEntries(
      r.fields.map((f) => [
        f.name,
        f.type === 'json'
          ? JSON.stringify(cur?.[f.name] ?? f.default ?? [], null, 2)
          : f.type === 'datetime'
            ? toLocal(cur?.[f.name])
            : f.type === 'number'
              ? String(cur?.[f.name] ?? '')
              : (cur?.[f.name] ?? f.default ?? (f.type === 'tags' ? [] : f.type === 'bool' ? false : '')),
      ]),
    ),
  );
  const refresh = useRefresh();
  const [pre, setPre] = useState(false);
  const save = useAction(
    async () => {
      const out: Record<string, any> = {};
      for (const f of r.fields) {
        let x = v[f.name];
        if (f.type === 'number') x = x === '' ? null : Number(x);
        if (f.type === 'datetime') x = x ? new Date(x).toISOString() : '';
        if (f.type === 'json')
          try {
            x = JSON.parse(x);
          } catch {
            throw new Error(`${f.label}: this is not valid JSON.`);
          }
        if (!cur || JSON.stringify(x) !== JSON.stringify(cur[f.name] ?? (f.type === 'number' ? null : undefined)))
          out[f.name] = x;
      }
      return cur ? patch(`/staff/r/${r.key}/${cur.id}`, out) : post(`/staff/r/${r.key}`, out);
    },
    {
      done: 'Saved.',
      then: async () => {
        await refresh('/staff', '/public');
        close();
      },
    },
  );
  const arch = useAction(() => patch(`/staff/r/${r.key}/${cur.id}`, { archived: !cur.archived }), {
    done: cur?.archived ? 'Restored.' : 'Archived.',
    then: async () => {
      await refresh('/staff');
      close();
    },
  });
  const [note, setNote] = useState(''),
    [ch, setCh] = useState('note');
  const add = useAction(() => post(`/staff/r/${r.key}/${cur.id}/note`, { channel: ch, note }), {
    then: async () => {
      setNote('');
      await refresh(`/staff/r/${r.key}/${cur.id}`);
    },
  });
  const back = useAction((ver: string) => post(`/staff/r/content/${cur.id}/restore/${ver}`), {
    done: 'Earlier version restored.',
    then: () => refresh('/staff', '/public'),
  });
  const input = (f: F) => {
    const p = { label: f.label, value: v[f.name], on: (x: any) => set((o) => ({ ...o, [f.name]: x })), help: f.help };
    const locked = (o: string) =>
      r.gates?.some((g) => g.field === f.name && g.values.includes(o) && !me.permissions.includes(g.permission));
    switch (f.type) {
      case 'select':
        return (
          <Field label={f.label} help={f.help}>
            {(i) => (
              <select id={i} className="field" value={v[f.name]} onChange={(e) => p.on(e.target.value)}>
                {f.options!.map((o) => (
                  <option key={o} value={o} disabled={locked(o)}>
                    {show(f, o)}
                    {locked(o) ? ' (needs an approver)' : ''}
                  </option>
                ))}
              </select>
            )}
          </Field>
        );
      case 'bool':
        return <Check {...p} />;
      case 'tags':
        return <TagInput {...p} max={40} />;
      case 'textarea':
        return <Text {...p} rows={3} max={f.max ?? 8000} required={f.required} />;
      case 'markdown':
        return (
          <div>
            <Text {...p} rows={12} max={f.max} help="Markdown. Add a library image with ![description](media:ID)." />
            <Button kind="text" onClick={() => setPre(!pre)}>
              {pre ? 'Hide preview' : 'Preview'}
            </Button>
            {pre && (
              <div className="mt-3 rounded-xl border border-line p-5">
                <Markdown text={v[f.name]} />
              </div>
            )}
          </div>
        );
      case 'json':
        return (
          <Field label={f.label} help={f.help}>
            {(i) => (
              <textarea
                id={i}
                rows={6}
                spellCheck={false}
                className="field font-mono text-[0.92rem]"
                value={v[f.name]}
                onChange={(e) => p.on(e.target.value)}
              />
            )}
          </Field>
        );
      default:
        return (
          <Text
            {...p}
            required={f.required}
            max={f.max}
            type={f.type === 'datetime' ? 'datetime-local' : f.type === 'text' ? 'text' : f.type}
          />
        );
    }
  };
  const wide = (f: F) => ['textarea', 'markdown', 'json', 'tags'].includes(f.type);
  return (
    <>
      <Form on={() => save.mutate()}>
        <fieldset disabled={!write} className="grid gap-5 sm:grid-cols-2">
          {r.fields.map((f) => (
            <div key={f.name} className={wide(f) ? 'sm:col-span-2' : ''}>
              {input(f)}
            </div>
          ))}
        </fieldset>
        {write && (
          <div className="flex flex-wrap justify-between gap-3">
            {cur ? (
              <Button kind="text" busy={arch.isPending} onClick={() => arch.mutate()}>
                {cur.archived ? 'Restore' : 'Archive'}
              </Button>
            ) : (
              <span />
            )}
            <Button type="submit" kind="main" busy={save.isPending}>
              Save {r.one}
            </Button>
          </div>
        )}
      </Form>
      {cur && (
        <section className="mt-8 border-t border-line pt-6">
          <h3 className="mb-3">Activity</h3>
          {write && r.key !== 'content' && (
            <form
              className="mb-5 flex flex-wrap gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (note.trim()) add.mutate();
              }}
            >
              <select aria-label="Channel" className="field !w-auto" value={ch} onChange={(e) => setCh(e.target.value)}>
                {['note', 'call', 'email', 'meeting', 'message'].map((c) => (
                  <option key={c} value={c}>
                    {words(c)}
                  </option>
                ))}
              </select>
              <input
                aria-label="What happened"
                placeholder="What happened"
                className="field min-w-0 flex-1 !w-auto"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <Button type="submit" busy={add.isPending}>
                Add
              </Button>
            </form>
          )}
          <ol className="space-y-3">
            {cur.history.map((h: any) => (
              <li key={h.id}>
                <span className="font-semibold">{h.by}</span> <span className="text-dim">{fmtTime(h.at)}</span>
                <p>
                  {h.kind === 'note'
                    ? `${words(h.channel)}: ${h.note}`
                    : (h.note ??
                      `Changed ${Object.keys(h.after)
                        .map((k) => r.fields.find((f) => f.name === k)?.label.toLowerCase() ?? k)
                        .join(', ')}.`)}
                </p>
                {r.key === 'content' &&
                  h.before &&
                  write &&
                  Object.keys(h.before).some((k) => !['status', 'slug'].includes(k)) && (
                    <Button kind="text" onClick={() => back.mutate(h.id)}>
                      Restore the version before this
                    </Button>
                  )}
              </li>
            ))}
            {!cur.history.length && (
              <li className="text-dim">No changes since it was created {fmtDate(cur.createdAt)}.</li>
            )}
          </ol>
        </section>
      )}
    </>
  );
}
const toLocal = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

export function Verification() {
  const [st, set] = useState('pending');
  const q = useGet(`/staff/applications?status=${st}`);
  const [x, sx] = useState<[any, 'approve' | 'reject'] | null>(null);
  const [w, sw] = useState<any>(null);
  const r = useRefresh();
  return (
    <>
      <Head
        title="Artist verification"
        help="artist-verification"
        intro="Check at least two independent signals before approving."
      />
      <div className="mb-6">
        <Tabs
          label="Status"
          value={st}
          on={set}
          items={[
            ['pending', 'Waiting'],
            ['decided', 'Approved'],
          ]}
        />
      </div>
      <Load q={q}>
        {(l) =>
          l.length ? (
            l.map((a: any) => (
              <Panel key={a.id} title={a.name} className="mb-5">
                <p className="text-dim">
                  Sent by {a.person.displayName} (@{a.person.handle}), {fmtDate(a.createdAt)}. Contact: {a.contactEmail}
                </p>
                <p className="my-4 max-w-[65ch] whitespace-pre-line">{a.bio}</p>
                <h3>Evidence</h3>
                <p className="mb-4 whitespace-pre-line">{a.evidence}</p>
                {a.links.map((u: string) => (
                  <a key={u} className="link block" href={u} target="_blank" rel="noopener noreferrer nofollow">
                    {u}
                  </a>
                ))}
                {a.status === 'pending' ? (
                  <div className="mt-6 flex gap-3">
                    <Button kind="main" onClick={() => sx([a, 'approve'])}>
                      Approve
                    </Button>
                    <Button kind="bad" onClick={() => sx([a, 'reject'])}>
                      Reject
                    </Button>
                  </div>
                ) : (
                  <div className="mt-4 space-y-4">
                    <p>
                      <strong>Review note:</strong> {a.reviewNote}
                    </p>
                    <p>
                      {a.live
                        ? 'Verified and public.'
                        : 'Verification withdrawn. The page is hidden and nobody can sign.'}
                    </p>
                    <Button kind={a.live ? 'bad' : 'side'} onClick={() => sw(a)}>
                      {a.live ? 'Withdraw verification' : 'Restore verification'}
                    </Button>
                  </div>
                )}
              </Panel>
            ))
          ) : (
            <Empty title={st === 'pending' ? 'No applications waiting' : 'None approved yet'} />
          )
        }
      </Load>
      {x && (
        <Reason
          title={x[1] === 'approve' ? `Verify ${x[0].name}?` : `Reject ${x[0].name}?`}
          label={x[1] === 'approve' ? 'How did you confirm this is the artist?' : 'Reason (the applicant sees this)'}
          action={x[1] === 'approve' ? 'Verify artist' : 'Reject'}
          bad={x[1] === 'reject'}
          close={() => sx(null)}
          run={async (note) => {
            await post(`/staff/applications/${x[0].id}/${x[1]}`, { note });
            await r('/staff', '/public/artists');
          }}
        />
      )}
      {w && (
        <Reason
          title={`${w.live ? 'Withdraw' : 'Restore'} verification for ${w.name}?`}
          label="Reason for the record"
          action={w.live ? 'Withdraw' : 'Restore'}
          bad={w.live}
          close={() => sw(null)}
          run={async (note) => {
            await post(`/staff/artists/${w.artistId}/verification`, { verified: !w.live, note });
            await r('/staff', '/public/artists');
          }}
        />
      )}
    </>
  );
}
export function Oversight() {
  const q = useGet('/staff/autographs');
  const [x, set] = useState<any>(null);
  const r = useRefresh();
  return (
    <>
      <Head
        title="Autographs"
        intro="The latest 100, each seal checked as this page loads."
        help="autograph-disputes"
      />
      <Load q={q}>
        {(l) =>
          l.length ? (
            <div className="panel relative overflow-x-auto">
              <table className="data w-full">
                <thead>
                  <tr>
                    <th>Artist</th>
                    <th>Edition</th>
                    <th>Type</th>
                    <th>Signed</th>
                    <th>Seal</th>
                    <th>Status</th>
                    <th>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {l.map((a: any) => (
                    <tr key={a.id}>
                      <td>
                        <Link className="link font-semibold" to={`/verify/${a.id}`}>
                          {a.artistName}
                        </Link>
                        <br />
                        <span className="text-dim">{a.eventTitle}</span>
                      </td>
                      <td>
                        {a.editionName} {a.editionNumber}
                      </td>
                      <td>{AUTHENTICITY[a.authenticity as keyof typeof AUTHENTICITY].label}</td>
                      <td>{fmtTime(a.issuedAt)}</td>
                      <td className={a.intact ? 'text-good' : 'font-bold text-bad'}>
                        {a.intact ? 'Intact' : 'Altered'}
                      </td>
                      <td>{words(a.status)}</td>
                      <td>
                        {a.status === 'valid' && (
                          <Button kind="text" className="!text-bad" onClick={() => set(a)}>
                            Revoke
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title="No autographs issued yet" />
          )
        }
      </Load>
      {x && (
        <Reason
          title="Revoke this autograph?"
          label="Reason (shown on the public record)"
          action="Revoke"
          bad
          close={() => set(null)}
          run={async (note) => {
            await post(`/staff/autographs/${x.id}/revoke`, { note });
            await r('/staff', '/verify');
          }}
        />
      )}
    </>
  );
}
export function Moderation() {
  const [st, set] = useState('open');
  const q = useGet(`/staff/reports?status=${st}`);
  const [x, sx] = useState<[any, string] | null>(null);
  const r = useRefresh();
  const A: [string, string][] = [
    ['dismiss', 'Dismiss'],
    ['remove', 'Remove content'],
    ['warn', 'Warn'],
    ['suspend', 'Suspend account'],
  ];
  return (
    <>
      <Head title="Moderation" help="moderation-and-support" intro="Oldest first. Reporters stay anonymous." />
      <div className="mb-6">
        <Tabs
          label="Status"
          value={st}
          on={set}
          items={[
            ['open', 'Open'],
            ['closed', 'Closed'],
          ]}
        />
      </div>
      <Load q={q}>
        {(l) =>
          l.length ? (
            l.map((a: any) => (
              <Panel key={a.id} className="mb-5">
                <h2>{words(a.reason)}</h2>
                <p className="text-dim">
                  {words(a.targetType)} reported {fmtTime(a.createdAt)}
                  {a.subject && <>, about {a.subject.displayName}</>}
                </p>
                {a.excerpt && (
                  <blockquote className="my-4 whitespace-pre-line rounded-xl bg-raise p-4">{a.excerpt}</blockquote>
                )}
                {a.details && <p className="mb-4">{a.details}</p>}
                {a.status === 'open' ? (
                  <div className="flex flex-wrap gap-2">
                    {A.filter(
                      ([k]) => k !== 'remove' || ['post', 'comment', 'message', 'event'].includes(a.targetType),
                    ).map(([k, t]) => (
                      <Button key={k} kind={k === 'suspend' ? 'bad' : 'side'} onClick={() => sx([a, k])}>
                        {t}
                      </Button>
                    ))}
                  </div>
                ) : (
                  <p>
                    <strong>{words(a.outcome)}:</strong> {a.outcomeNote}
                  </p>
                )}
              </Panel>
            ))
          ) : (
            <Empty title={st === 'open' ? 'Nothing to review' : 'No closed reports'} />
          )
        }
      </Load>
      {x && (
        <Reason
          title={A.find((a) => a[0] === x[1])![1]}
          label={x[1] === 'warn' ? 'Message to the member' : 'Note for the record'}
          action="Confirm"
          bad={x[1] === 'suspend' || x[1] === 'remove'}
          close={() => sx(null)}
          run={async (note) => {
            await post(`/staff/reports/${x[0].id}/resolve`, { action: x[1], note });
            await r('/staff');
          }}
        />
      )}
    </>
  );
}
export function Members() {
  const me = useMe();
  const [q, sq] = useState(''),
    [only, so] = useState(false);
  const d = useGet(`/staff/users?q=${encodeURIComponent(q)}${only ? '&staff=1' : ''}`);
  const [role, sr] = useState<any>(null),
    [sus, ss] = useState<any>(null);
  const r = useRefresh();
  const save = useAction(() => put(`/staff/users/${role.uid}/roles`, { roles: role.staffRoles }), {
    done: 'Roles updated.',
    then: async () => {
      sr(null);
      await r('/staff/users');
    },
  });
  return (
    <>
      <Head title="People and roles" help="admin-handbook" />
      <div className="mb-5 flex flex-wrap items-center gap-5">
        <input
          aria-label="Search people"
          placeholder="Name, handle or email"
          className="field sm:!w-72"
          value={q}
          onChange={(e) => sq(e.target.value)}
        />
        <Check label="Team only" value={only} on={so} />
      </div>
      <Load q={d}>
        {(l) =>
          l.length ? (
            <div className="panel relative overflow-x-auto">
              <table className="data w-full">
                <thead>
                  <tr>
                    <th>Person</th>
                    <th>Email</th>
                    <th>Roles</th>
                    <th>Status</th>
                    <th>Joined</th>
                    <th>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {l.map((u: any) => (
                    <tr key={u.uid}>
                      <td>
                        <span className="font-semibold">{u.displayName}</span>
                        <br />
                        <span className="text-dim">@{u.handle}</span>
                      </td>
                      <td>{u.email}</td>
                      <td>{u.staffRoles.map((x: keyof typeof STAFF_ROLES) => STAFF_ROLES[x].label).join(', ')}</td>
                      <td className={u.status === 'suspended' ? 'text-bad' : ''}>{words(u.status)}</td>
                      <td>{fmtDate(u.createdAt, { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                      <td className="whitespace-nowrap">
                        {me.permissions.includes('roles.manage') && u.uid !== me.uid && (
                          <Button kind="text" onClick={() => sr(u)}>
                            Roles
                          </Button>
                        )}
                        {me.permissions.includes('users.manage') && u.uid !== me.uid && (
                          <Button kind="text" onClick={() => ss(u)}>
                            {u.status === 'active' ? 'Suspend' : 'Reinstate'}
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title="Nobody matches" />
          )
        }
      </Load>
      {role && (
        <Modal title={`Roles for ${role.displayName}`} close={() => sr(null)}>
          <Form on={() => save.mutate()}>
            {Object.entries(STAFF_ROLES).map(([k, x]) => (
              <Check
                key={k}
                label={x.label}
                help={
                  (x.permissions as readonly string[]).length === 20
                    ? 'Everything, including roles.'
                    : x.permissions.join(', ')
                }
                value={role.staffRoles.includes(k)}
                on={(on) =>
                  sr({
                    ...role,
                    staffRoles: on ? [...role.staffRoles, k] : role.staffRoles.filter((y: string) => y !== k),
                  })
                }
              />
            ))}
            <Button type="submit" kind="main" busy={save.isPending}>
              Save roles
            </Button>
          </Form>
        </Modal>
      )}
      {sus && (
        <Reason
          title={`${sus.status === 'active' ? 'Suspend' : 'Reinstate'} ${sus.displayName}?`}
          label="Reason"
          action="Confirm"
          bad={sus.status === 'active'}
          close={() => ss(null)}
          run={async (note) => {
            await post(`/staff/users/${sus.uid}/status`, {
              status: sus.status === 'active' ? 'suspended' : 'active',
              note,
            });
            await r('/staff/users');
          }}
        />
      )}
    </>
  );
}
export function Runs() {
  const q = useGet('/staff/automations/runs');
  const r = useRefresh();
  const again = useAction((id: string) => post(`/staff/automations/runs/${id}/retry`), {
    then: () => r('/staff/automations'),
  });
  const tick = useAction(() => post('/staff/automations/tick'), {
    done: (x) => `${x.published} published, ${x.retried} retried, ${x.recovered} recovered.`,
    then: () => r('/staff'),
  });
  return (
    <>
      <Head
        title="Automation runs"
        help="automations"
        intro="The scheduler runs every five minutes. Failed runs retry with growing gaps, up to four times."
      >
        <Button busy={tick.isPending} onClick={() => tick.mutate()}>
          Run scheduler now
        </Button>
      </Head>
      <Load q={q}>
        {(l) =>
          l.length ? (
            <div className="panel relative overflow-x-auto">
              <table className="data w-full">
                <thead>
                  <tr>
                    <th>Automation</th>
                    <th>Result</th>
                    <th>What it did</th>
                    <th>Tries</th>
                    <th>When</th>
                    <th>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {l.map((x: any) => (
                    <tr key={x.id}>
                      <td className="font-semibold">{x.name}</td>
                      <td
                        className={
                          x.status === 'succeeded' ? 'text-good' : x.status === 'dead' ? 'text-bad' : 'text-lamp'
                        }
                      >
                        {x.status === 'dead' ? 'Failed' : words(x.status)}
                      </td>
                      <td>
                        {Object.values(x.done as Record<string, string>).map((t, i) => (
                          <div key={i}>{words(t)}</div>
                        ))}
                        {x.error && <div className="text-bad">{x.error}</div>}
                      </td>
                      <td className="tabular-nums">{x.attempts}</td>
                      <td className="whitespace-nowrap">{fmtTime(x.updatedAt)}</td>
                      <td>
                        {['dead', 'retrying'].includes(x.status) && (
                          <Button onClick={() => again.mutate(x.id)}>Retry</Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title="Nothing has run yet">Runs appear when a trigger fires.</Empty>
          )
        }
      </Load>
    </>
  );
}
export function Audit() {
  const q = useGet('/staff/audit');
  const [more, set] = useState<any[]>([]);
  const last = [...(q.data ?? []), ...more].at(-1);
  const a = useAction(() => get(`/staff/audit?before=${encodeURIComponent(last.at)}`), {
    then: (x) => set([...more, ...x]),
  });
  return (
    <>
      <Head title="Audit log" intro="Privileged actions, newest first. Entries cannot be edited from the app." />
      <Load q={q}>
        {(l) =>
          l.length ? (
            <>
              <div className="panel relative overflow-x-auto">
                <table className="data w-full">
                  <thead>
                    <tr>
                      <th>When</th>
                      <th>Who</th>
                      <th>Action</th>
                      <th>Record</th>
                      <th>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...l, ...more].map((x: any) => (
                      <tr key={x.id}>
                        <td className="whitespace-nowrap">{fmtTime(x.at)}</td>
                        <td>{words(x.actorName)}</td>
                        <td className="font-semibold">{x.action}</td>
                        <td className="break-all">{x.target}</td>
                        <td className="break-words text-dim">
                          {Object.entries(x.details)
                            .map(([k, v]) => `${words(k)}: ${Array.isArray(v) ? v.join(', ') || 'none' : String(v)}`)
                            .join('. ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-5 text-center">
                <Button busy={a.isPending} onClick={() => a.mutate()}>
                  Show older
                </Button>
              </div>
            </>
          ) : (
            <Empty title="No entries yet" />
          )
        }
      </Load>
    </>
  );
}
export function MediaLibrary() {
  const q = useGet('/staff/media');
  const [f, sf] = useState<File | null>(null),
    [v, s] = useState({ alt: '', rights: 'own_work', licence: '' });
  const r = useRefresh();
  const a = useAction(() => upload(f!, 'cms', v), {
    done: 'Added to the library.',
    then: async () => {
      sf(null);
      s({ alt: '', rights: 'own_work', licence: '' });
      await r('/staff/media');
    },
  });
  return (
    <>
      <Head title="Media library" help="cms">
        <label className="btn btn-main">
          Upload image
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(e) => sf(e.target.files?.[0] ?? null)}
          />
        </label>
      </Head>
      <Load q={q}>
        {(l) =>
          l.length ? (
            <div className="grid grid-cols-2 gap-5 md:grid-cols-3">
              {l.map((m: any) => (
                <figure key={m.id}>
                  <Photo id={m.id} alt={m.alt} className="aspect-[4/3] w-full rounded-xl object-cover" />
                  <figcaption className="mt-2">
                    <p>{m.alt}</p>
                    <p className="text-dim">
                      {words(m.rights)}
                      {m.licence && `: ${m.licence}`}. {m.width} by {m.height}.
                    </p>
                    <code className="break-all text-[0.9rem]">{m.id}</code>
                  </figcaption>
                </figure>
              ))}
            </div>
          ) : (
            <Empty title="No images yet">Every image needs a description and a note on who owns it.</Empty>
          )
        }
      </Load>
      {f && (
        <Modal title="Add image" close={() => sf(null)}>
          <Form on={() => a.mutate()}>
            <p>{f.name}</p>
            <Text
              label="Describe the image"
              help="Read aloud to people who cannot see it."
              value={v.alt}
              on={(x) => s({ ...v, alt: x })}
              required
              max={300}
            />
            <Select
              label="Rights"
              value={v.rights}
              on={(x) => s({ ...v, rights: x })}
              options={[
                ['own_work', 'Made by Same Set'],
                ['licensed', 'Licensed'],
                ['permission', 'Used with permission'],
              ]}
            />
            {v.rights !== 'own_work' && (
              <Text
                label="Licence or permission details"
                value={v.licence}
                on={(x) => s({ ...v, licence: x })}
                required
                max={300}
              />
            )}
            <Button type="submit" kind="main" busy={a.isPending}>
              Add to library
            </Button>
          </Form>
        </Modal>
      )}
    </>
  );
}
export function AiTeam() {
  const q = useGet('/staff/ai');
  const [role, sr] = useState<AiRole>('director'),
    [b, sb] = useState('');
  const r = useRefresh();
  const go = useAction(() => post(`/staff/ai/${role}`, { brief: b }), {
    done: 'Draft ready to review.',
    then: () => r('/staff/ai'),
  });
  const dec = useAction((x: [string, string]) => post(`/staff/ai/drafts/${x[0]}/${x[1]}`), {
    done: (x) => (x.contentId ? 'Saved as a content draft.' : 'Discarded.'),
    then: () => r('/staff'),
  });
  const R = AI_ROLES[role];
  return (
    <>
      <Head
        title="AI marketing team"
        help="ai-marketing"
        intro="Eight assistants that draft. People check, approve and publish."
      />
      <Load q={q}>
        {(d) => (
          <div className="grid gap-10 lg:grid-cols-[20rem_1fr]">
            <div role="group" aria-label="Role" className="grid content-start gap-1">
              {Object.entries(AI_ROLES).map(([k, x]) => (
                <button
                  key={k}
                  aria-pressed={k === role}
                  className={`rounded-xl px-4 py-3 text-left ${k === role ? 'bg-raise' : 'hover:bg-raise'}`}
                  onClick={() => sr(k as AiRole)}
                >
                  <span className="block font-semibold">{x.label}</span>
                  <span className="text-dim">{x.job}</span>
                </button>
              ))}
            </div>
            <div className="min-w-0">
              {!d.configured && (
                <p className="panel mb-6 border-lamp p-5">
                  <strong>AI is not connected.</strong> Add an API key on the server to use these assistants. Nothing is
                  simulated in the meantime.
                </p>
              )}
              <Form on={() => go.mutate()}>
                <Text
                  label={`Brief for the ${R.label}`}
                  help={`You will get: ${R.output}`}
                  rows={6}
                  value={b}
                  on={sb}
                  required
                  max={6000}
                />
                <div className="flex flex-wrap items-center gap-4">
                  <Button type="submit" kind="main" disabled={!d.configured} busy={go.isPending}>
                    {go.isPending ? 'Writing' : 'Draft it'}
                  </Button>
                  <span className="text-dim">
                    ${d.spent.toFixed(2)} of ${d.budget} used this month
                  </span>
                </div>
              </Form>
              <div className="mt-10 space-y-6">
                {d.drafts.map((x: any) => (
                  <Panel key={x.id} title={AI_ROLES[x.role as AiRole].label}>
                    <p className="mb-4 text-dim">
                      AI-generated by {x.model}, {fmtTime(x.at)}. Not verified.
                    </p>
                    <Markdown text={x.text} />
                    {x.status === 'needs_review' ? (
                      <div className="mt-6 flex gap-3">
                        <Button kind="main" onClick={() => dec.mutate([x.id, 'use'])}>
                          Save as content draft
                        </Button>
                        <Button onClick={() => dec.mutate([x.id, 'discard'])}>Discard</Button>
                      </div>
                    ) : (
                      <p className="mt-4 font-semibold">{words(x.status)}</p>
                    )}
                  </Panel>
                ))}
              </div>
            </div>
          </div>
        )}
      </Load>
    </>
  );
}
