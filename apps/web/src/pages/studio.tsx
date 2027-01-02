import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate, useOutletContext, useParams } from 'react-router';
import {
  ARTIST_PERMISSIONS,
  ARTIST_PERMISSION_IDS,
  AUTHENTICITY,
  GENRES,
  type ArtistPermission,
  type Signature,
} from '@same-set/core';
import { Lockup } from '../brand';
import { Ink, Qr, SignPad } from '../card';
import {
  del,
  download,
  fmtDate,
  fmtTime,
  ORIGIN,
  post,
  put,
  today,
  upload,
  useGet,
  useRefresh,
  words,
  type Me,
} from '../lib';
import {
  Avatar,
  Button,
  Check,
  Chips,
  Empty,
  Form,
  Head,
  Load,
  Modal,
  Panel,
  Photo,
  Reason,
  Select,
  Stat,
  TagInput,
  Text,
  useAction,
} from '../ui';

type Studio = { me: Me; aid: string; d: any; can: (p: ArtistPermission) => boolean };
const useStudio = () => useOutletContext<Studio>();
export function Apply() {
  const q = useGet('/artists/applications/mine');
  const [v, s] = useState({
    name: '',
    slug: '',
    bio: '',
    genres: [] as string[],
    links: [] as string[],
    evidence: '',
    contactEmail: '',
  });
  const r = useRefresh();
  const a = useAction(() => post('/artists/apply', v), {
    done: 'Application sent.',
    then: () => r('/artists/applications'),
  });
  const pending = q.data?.find((x: any) => x.status === 'pending');
  const no = q.data?.find((x: any) => x.status === 'rejected');
  return (
    <div className="max-w-2xl">
      <Head
        title="Apply as an artist"
        help="artist-onboarding"
        intro="A person on our team checks every application, so nobody can sign in your name."
      />
      {pending ? (
        <Empty title={`We are reviewing ${pending.name}`}>
          Sent {fmtDate(pending.createdAt)}. We will notify you here.
        </Empty>
      ) : (
        <>
          {no && (
            <p className="panel mb-6 p-5">
              <strong>{no.name} was not approved.</strong> {no.reason} You can apply again.
            </p>
          )}
          <Form on={() => a.mutate()}>
            <Text
              label="Artist or band name"
              value={v.name}
              on={(x) =>
                s({
                  ...v,
                  name: x,
                  slug: x
                    .toLowerCase()
                    .normalize('NFKD')
                    .replace(/[^a-z0-9]+/g, '-')
                    .replace(/^-|-$/g, ''),
                })
              }
              required
              max={120}
            />
            <Text
              label="Page address"
              help={`${ORIGIN}/artists/${v.slug || 'your-name'}`}
              value={v.slug}
              on={(x) => s({ ...v, slug: x })}
              required
              max={60}
            />
            <Text label="Biography" rows={5} value={v.bio} on={(x) => s({ ...v, bio: x })} required max={3000} />
            <Chips label="Genres" options={GENRES} value={v.genres} on={(x) => s({ ...v, genres: x })} max={6} />
            <TagInput
              label="Official links"
              help="Your website or official profiles, starting with https://. Press Enter after each."
              value={v.links}
              on={(x) => s({ ...v, links: x })}
              max={8}
            />
            <Text
              label="How can we confirm it is you?"
              rows={4}
              help="For example: a post from your official account naming your Same Set handle, or your manager's company email. Do not send ID documents here."
              value={v.evidence}
              on={(x) => s({ ...v, evidence: x })}
              required
              max={2000}
            />
            <Text
              label="Contact email"
              type="email"
              value={v.contactEmail}
              on={(x) => s({ ...v, contactEmail: x })}
              required
            />
            <Button type="submit" kind="main" busy={a.isPending}>
              Send application
            </Button>
          </Form>
        </>
      )}
    </div>
  );
}
export function StudioShell() {
  const me = useOutletContext<Me>();
  const { aid: param } = useParams();
  const go = useNavigate();
  const aid = param ?? me.artists[0]?.id;
  useEffect(() => {
    if (!param && aid) go(`/studio/${aid}`, { replace: true });
  }, [param, aid]);
  const q = useGet(aid ? `/studio/${aid}` : null);
  if (!aid) return <Apply />;
  return (
    <Load q={q}>
      {(d) => {
        const can = (p: ArtistPermission) => d.owner || d.permissions.includes(p);
        const nav: [string, string, boolean][] = [
          ['', 'Overview', true],
          ['/events', 'Events', can('events.edit')],
          ['/signing', 'Signing', true],
          ['/requests', `Requests${d.stats.pending ? ` (${d.stats.pending})` : ''}`, can('autographs.sign')],
          ['/issued', 'Issued', can('reports.export')],
          ['/news', 'News', can('posts.publish')],
          ['/earnings', 'Earnings', d.owner],
          ['/team', 'Team', can('team.manage')],
          ['/profile', 'Profile', can('profile.edit')],
        ];
        return (
          <>
            <div className="mb-8 flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-line pb-3">
              {me.artists.length > 1 ? (
                <select
                  aria-label="Artist"
                  className="field !w-auto font-semibold"
                  value={aid}
                  onChange={(e) => go(`/studio/${e.target.value}`)}
                >
                  {me.artists.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="show text-lg">{d.artist.name}</span>
              )}
              <nav aria-label="Studio" className="flex flex-wrap gap-x-5">
                {nav
                  .filter((n) => n[2])
                  .map(([to, l]) => (
                    <NavLink
                      key={to}
                      end={!to}
                      to={`/studio/${aid}${to}`}
                      className={({ isActive }) =>
                        `py-2 font-medium ${isActive ? 'underline decoration-2 underline-offset-8' : 'text-dim hover:text-ink'}`
                      }
                    >
                      {l}
                    </NavLink>
                  ))}
              </nav>
            </div>
            <Outlet context={{ me, aid, d, can } satisfies Studio} />
          </>
        );
      }}
    </Load>
  );
}
export function StudioHome() {
  const { d, aid } = useStudio();
  const s = d.stats;
  return (
    <>
      <Head title="Artist studio" help="autograph-studio">
        <Link className="btn btn-side" to={`/artists/${d.artist.slug}`}>
          Public page
        </Link>
        <Link className="btn btn-main" to={`/studio/${aid}/signing`}>
          Start signing
        </Link>
      </Head>
      <div className="mb-10 grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Stat n={s.issued} label="autographs issued" />
        <Stat n={s.savedToWallets} label="wallets hold your shows" />
        <Stat n={s.followers} label="followers" />
        <Stat n={s.pending} label="requests waiting" />
        <Stat n={s.events} label="events" />
        <Stat n={s.posts} label="posts" />
        <Stat n={s.revoked} label="revoked" />
      </div>
      <div className="grid gap-8 md:grid-cols-2">
        <Panel title="Editions">
          {d.editions.length ? (
            d.editions.slice(0, 6).map((e: any) => (
              <div key={e.id} className="mb-4">
                <div className="flex justify-between gap-3">
                  <span className="font-semibold">{e.name}</span>
                  <span className="tabular-nums">
                    {e.issued} of {e.limit}
                  </span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-raise">
                  <div className="h-full rounded-full bg-blue" style={{ width: `${(e.issued / e.limit) * 100}%` }} />
                </div>
                <p className="mt-1 text-dim">{e.eventTitle}</p>
              </div>
            ))
          ) : (
            <p className="text-dim">Create an event, then an edition for it.</p>
          )}
        </Panel>
        <Panel title="Latest autographs">
          {d.recent.length ? (
            d.recent.map((a: any) => (
              <Link
                key={a.id}
                to={`/verify/${a.id}`}
                className="flex items-center gap-4 border-t border-line py-2.5 first:border-0"
              >
                <Ink signature={a.signature} label="" className="w-20 shrink-0" />
                <span>
                  <span className="font-semibold">
                    {a.editionName} {a.editionNumber}
                  </span>
                  <span className="block text-dim">
                    {fmtTime(a.issuedAt)}
                    {a.status === 'revoked' && ', revoked'}
                  </span>
                </span>
              </Link>
            ))
          ) : (
            <p className="text-dim">Nothing signed yet.</p>
          )}
        </Panel>
      </div>
    </>
  );
}
export function StudioEvents() {
  const { d, aid } = useStudio();
  const e0 = {
    title: '',
    tour: '',
    kind: 'concert',
    venueName: '',
    city: '',
    country: '',
    date: '',
    startTime: '',
    ticketUrl: '',
    description: '',
  };
  const [open, set] = useState(false);
  const [v, s] = useState(e0);
  const r = useRefresh();
  const f = (k: keyof typeof e0) => ({ value: v[k], on: (x: string) => s({ ...v, [k]: x }) });
  const a = useAction(() => post(`/studio/${aid}/events`, v), {
    done: 'Event published.',
    then: async () => {
      set(false);
      s(e0);
      await r('/studio', '/public');
    },
  });
  const st = useAction((x: [string, string]) => post(`/studio/${aid}/events/${x[0]}/status`, { status: x[1] }), {
    done: 'Updated.',
    then: () => r('/studio', '/public'),
  });
  return (
    <>
      <Head title="Events">
        <Button kind="main" onClick={() => set(true)}>
          Add event
        </Button>
      </Head>
      {d.events.length ? (
        <ul className="border-b border-line">
          {d.events.map((e: any) => (
            <li key={e.id} className="flex flex-wrap items-center gap-3 border-t border-line py-4">
              <div className="min-w-0 flex-1">
                <Link to={`/events/${e.id}`} className="font-semibold">
                  {e.title}
                </Link>
                <p className="text-dim">
                  {fmtDate(e.date)}, {e.venueName}, {e.city}. {words(e.status)}.
                </p>
              </div>
              {e.status === 'published' && (
                <>
                  {e.date <= today() && <Button onClick={() => st.mutate([e.id, 'completed'])}>Mark completed</Button>}
                  <Button kind="text" onClick={() => st.mutate([e.id, 'cancelled'])}>
                    Cancel event
                  </Button>
                </>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <Empty title="No events yet">Add the show you want to sign at.</Empty>
      )}
      {open && (
        <Modal title="Add event" close={() => set(false)}>
          <Form on={() => a.mutate()}>
            <Text label="Event name" required max={160} {...f('title')} />
            <Select
              label="Kind"
              {...f('kind')}
              options={[
                ['concert', 'Concert'],
                ['festival', 'Festival'],
                ['tour_date', 'Tour date'],
              ]}
            />
            <Text label="Tour (optional)" {...f('tour')} />
            <Text label="Venue" required {...f('venueName')} />
            <div className="grid gap-5 sm:grid-cols-2">
              <Text label="City" required {...f('city')} />
              <Text label="Country" required {...f('country')} />
              <Text label="Date" type="date" required {...f('date')} />
              <Text label="Start time (optional)" type="time" {...f('startTime')} />
            </div>
            <Text label="Official ticket link (optional)" type="url" placeholder="https://" {...f('ticketUrl')} />
            <Text label="Description (optional)" rows={3} {...f('description')} />
            <Button type="submit" kind="main" busy={a.isPending}>
              Publish event
            </Button>
          </Form>
        </Modal>
      )}
    </>
  );
}
export function Signing() {
  const { d, aid, can } = useStudio();
  const q = useGet(`/studio/${aid}/sessions`);
  const r = useRefresh(),
    go = useNavigate();
  const [ed, setEd] = useState(false),
    [v, s] = useState({ name: '', eventId: '', limit: '100', remoteAllowed: false }),
    [ses, setSes] = useState<string | null>(null),
    [table, setTable] = useState('Merch table');
  const mk = useAction(() => post(`/studio/${aid}/editions`, { ...v, limit: Number(v.limit) }), {
    done: 'Edition created.',
    then: async () => {
      setEd(false);
      await r('/studio');
    },
  });
  const open = useAction(() => post(`/studio/${aid}/sessions`, { editionId: ses, station: table }), {
    then: async (x) => {
      void r('/studio');
      go(`/studio/${aid}/signing/${x.id}`);
    },
  });
  const close = useAction((id: string) => post(`/studio/${aid}/editions/${id}/close`), {
    done: 'Edition closed.',
    then: () => r('/studio'),
  });
  const manage = can('editions.manage');
  return (
    <>
      <Head title="Signing" help="issuing-autographs">
        {manage && (
          <Button
            kind="main"
            disabled={!d.events.length}
            onClick={() => {
              s({ ...v, eventId: d.events[0]?.id ?? '' });
              setEd(true);
            }}
          >
            New edition
          </Button>
        )}
      </Head>
      <section className="mb-10">
        <h2 className="mb-3">Open tables</h2>
        <Load q={q}>
          {(l) => {
            const o = l.filter((x: any) => x.status === 'open');
            return o.length ? (
              o.map((x: any) => (
                <Link
                  key={x.id}
                  to={`/studio/${aid}/signing/${x.id}`}
                  className="panel mb-3 flex items-center justify-between p-5"
                >
                  <span>
                    <span className="font-semibold">{x.station}</span>
                    <span className="block text-dim">
                      {x.edition}, {x.eventTitle}
                    </span>
                  </span>
                  <span className="link">Open table</span>
                </Link>
              ))
            ) : (
              <p className="text-dim">No signing table is open.</p>
            );
          }}
        </Load>
      </section>
      <section>
        <h2 className="mb-3">Editions</h2>
        {d.editions.length ? (
          <ul className="border-b border-line">
            {d.editions.map((e: any) => (
              <li key={e.id} className="flex flex-wrap items-center gap-3 border-t border-line py-4">
                <div className="min-w-0 flex-1">
                  <span className="font-semibold">{e.name}</span>
                  <p className="text-dim">
                    {e.eventTitle}. {e.issued} of {e.limit} issued.{' '}
                    {e.closed ? 'Closed.' : e.remoteAllowed ? 'Table and remote.' : 'Table only.'}
                  </p>
                </div>
                {manage && !e.closed && (
                  <>
                    <Button onClick={() => setSes(e.id)}>Open a table</Button>
                    <Button kind="text" onClick={() => close.mutate(e.id)}>
                      Close edition
                    </Button>
                  </>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <Empty title="No editions yet">
            {d.events.length
              ? 'An edition sets how many autographs you will give for one concert.'
              : 'Add an event first. Each edition belongs to one concert.'}
          </Empty>
        )}
      </section>
      {ed && (
        <Modal title="New edition" close={() => setEd(false)}>
          <Form on={() => mk.mutate()}>
            <Text
              label="Name"
              placeholder="Opening night"
              value={v.name}
              on={(x) => s({ ...v, name: x })}
              required
              max={120}
            />
            <Select
              label="Concert"
              value={v.eventId}
              on={(x) => s({ ...v, eventId: x })}
              options={d.events.map((e: any) => [e.id, `${e.title}, ${e.date}`] as const)}
            />
            <Text
              label="How many"
              type="number"
              min="1"
              help="This limit cannot be raised later. That is what makes the numbers mean something."
              value={v.limit}
              on={(x) => s({ ...v, limit: x })}
              required
            />
            <Check
              label="Also allow remote requests after the concert"
              value={v.remoteAllowed}
              on={(x) => s({ ...v, remoteAllowed: x })}
            />
            <Button type="submit" kind="main" busy={mk.isPending}>
              Create edition
            </Button>
          </Form>
        </Modal>
      )}
      {ses && (
        <Modal title="Open a signing table" close={() => setSes(null)}>
          <Form on={() => open.mutate()}>
            <Text
              label="Table name"
              help="Fans see this, so they know where to go."
              value={table}
              on={setTable}
              required
              max={60}
            />
            <Button type="submit" kind="main" busy={open.isPending}>
              Open table
            </Button>
          </Form>
        </Modal>
      )}
    </>
  );
}
export function Station() {
  const { aid, d, can } = useStudio();
  const { sid } = useParams();
  const q = useGet(`/studio/${aid}/sessions/${sid}`, { refetchInterval: 4000 });
  const [who, setWho] = useState<any>(null);
  const r = useRefresh(),
    go = useNavigate();
  const close = useAction(() => post(`/studio/${aid}/sessions/${sid}/close`), {
    done: 'Table closed.',
    then: async () => {
      void r('/studio');
      go(`/studio/${aid}/signing`);
    },
  });
  return (
    <Load q={q}>
      {(s) => (
        <>
          <Head
            title={s.station}
            intro={`${s.edition.name}, ${s.edition.eventTitle}. ${s.edition.issued} of ${s.edition.limit} issued.`}
          >
            {s.status === 'open' && can('editions.manage') && (
              <Button onClick={() => close.mutate()}>Close table</Button>
            )}
          </Head>
          {s.status !== 'open' ? (
            <Empty title="This table is closed" />
          ) : (
            <div className="grid gap-10 md:grid-cols-[auto_1fr]">
              <div className="mx-auto text-center">
                <div className="mb-5 flex justify-center">
                  <Lockup height={34} />
                </div>
                <Qr
                  value={`${ORIGIN}/sign/${sid}?t=${s.qr.token}`}
                  label="QR code for fans to join the signing line"
                  size={280}
                />
                <p className="mt-3 max-w-[280px] text-dim">
                  Fans scan this. It changes every 30 seconds, so photos of it stop working.
                </p>
              </div>
              <section>
                <h2 className="mb-3">In line</h2>
                {s.queue.length ? (
                  <ul className="border-b border-line">
                    {s.queue.map((x: any) => (
                      <li key={x.id} className="flex items-center gap-4 border-t border-line py-4">
                        <Avatar p={x.fan} />
                        <span className="min-w-0 flex-1 truncate font-semibold">{x.fan.displayName}</span>
                        {can('autographs.sign') && (
                          <Button kind="main" onClick={() => setWho(x)}>
                            Sign
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-dim">Waiting for the first scan.</p>
                )}
              </section>
            </div>
          )}
          {who && <Issue aid={aid} owner={d.owner} req={who} station close={() => setWho(null)} />}
        </>
      )}
    </Load>
  );
}
function Issue({
  aid,
  owner,
  req,
  station,
  close,
}: {
  aid: string;
  owner: boolean;
  req: any;
  station?: boolean;
  close: () => void;
}) {
  const [sig, set] = useState<Signature>([]);
  const [code, setCode] = useState('');
  const r = useRefresh();
  const a = useAction(() => post(`/studio/${aid}/requests/${req.id}/issue`, { signature: sig, code }), {
    done: (x) => `Signed. Number ${x.number} is in their wallet.`,
    then: async () => {
      await r('/studio');
      close();
    },
  });
  return (
    <Modal title={`Sign for ${req.fan.displayName}`} close={close} wide>
      <Form on={() => a.mutate()}>
        {station && (
          <Text
            label="Code on the fan's screen"
            value={code}
            on={(x) => setCode(x.toUpperCase())}
            required
            max={4}
            auto="off"
          />
        )}
        <SignPad on={set} label="Signature area" />
        <p className="text-dim">
          {owner
            ? 'This will be recorded as signed by the artist.'
            : 'You are signing as an authorized representative, and the record will say so.'}
        </p>
        <Button
          type="submit"
          kind="main"
          busy={a.isPending}
          disabled={sig.reduce((n, s) => n + s.length, 0) < 8}
          className="w-full"
        >
          Issue autograph
        </Button>
      </Form>
    </Modal>
  );
}
export function Requests() {
  const { aid, d } = useStudio();
  const q = useGet(`/studio/${aid}/requests`);
  const [who, setWho] = useState<any>(null),
    [no, setNo] = useState<any>(null);
  const r = useRefresh();
  return (
    <>
      <Head title="Remote requests" intro="From fans who saved the concert to their wallet." />
      <Load q={q}>
        {(l) =>
          l.length ? (
            <ul className="border-b border-line">
              {l.map((x: any) => (
                <li key={x.id} className="flex flex-wrap items-center gap-4 border-t border-line py-4">
                  <Avatar p={x.fan} />
                  <div className="min-w-0 flex-1">
                    <span className="font-semibold">{x.fan.displayName}</span>
                    <p className="text-dim">
                      {x.editionName}, {x.eventTitle}
                    </p>
                    {x.note && <p>{x.note}</p>}
                  </div>
                  <Button kind="main" onClick={() => setWho(x)}>
                    Sign
                  </Button>
                  <Button onClick={() => setNo(x)}>Decline</Button>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="No requests waiting">Turn on remote requests when you create an edition.</Empty>
          )
        }
      </Load>
      {who && <Issue aid={aid} owner={d.owner} req={who} close={() => setWho(null)} />}
      {no && (
        <Reason
          title="Decline request"
          label="Reason (the fan sees this)"
          action="Decline"
          close={() => setNo(null)}
          run={async (reason) => {
            await post(`/studio/${aid}/requests/${no.id}/decline`, { reason });
            await r('/studio');
          }}
        />
      )}
    </>
  );
}
export function Issued() {
  const { aid, can } = useStudio();
  const q = useGet(`/studio/${aid}/autographs`);
  const [x, set] = useState<[any, 'revoke' | 'correct'] | null>(null);
  const r = useRefresh();
  const csv = useAction(() => download(`/studio/${aid}/autographs?format=csv`, 'autographs.csv'));
  return (
    <>
      <Head title="Issued autographs" help="issuing-autographs">
        <Button busy={csv.isPending} onClick={() => csv.mutate()}>
          Export CSV
        </Button>
      </Head>
      <Load q={q}>
        {(l) =>
          l.length ? (
            <div className="panel relative overflow-x-auto">
              <table className="data w-full">
                <thead>
                  <tr>
                    <th>Signature</th>
                    <th>Edition</th>
                    <th>Type</th>
                    <th>Signed</th>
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
                        <Link to={`/verify/${a.id}`}>
                          <Ink signature={a.signature} label="Open record" className="w-24" />
                        </Link>
                      </td>
                      <td>
                        {a.editionName}
                        <br />
                        <span className="text-dim">
                          {a.editionNumber} of {a.editionLimit}
                        </span>
                      </td>
                      <td>{AUTHENTICITY[a.authenticity as keyof typeof AUTHENTICITY].label}</td>
                      <td>{fmtTime(a.issuedAt)}</td>
                      <td className={a.status === 'revoked' ? 'text-bad' : 'text-good'}>{words(a.status)}</td>
                      <td className="whitespace-nowrap">
                        {can('autographs.correct') && a.status === 'valid' && (
                          <>
                            <Button kind="text" onClick={() => set([a, 'correct'])}>
                              Add correction
                            </Button>
                            <Button kind="text" className="!text-bad" onClick={() => set([a, 'revoke'])}>
                              Revoke
                            </Button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title="Nothing issued yet" />
          )
        }
      </Load>
      {x && (
        <Reason
          title={x[1] === 'revoke' ? 'Revoke this autograph?' : 'Add a correction'}
          label="Reason (shown on the public record)"
          action={x[1] === 'revoke' ? 'Revoke' : 'Add correction'}
          bad={x[1] === 'revoke'}
          close={() => set(null)}
          run={async (note) => {
            await post(`/studio/${aid}/autographs/${x[0].id}/${x[1]}`, { note });
            await r('/studio', '/verify');
          }}
        />
      )}
    </>
  );
}
export function News() {
  const { aid, d } = useStudio();
  const q = useGet(`/public/artists/${d.artist.slug}`);
  const [t, set] = useState('');
  const r = useRefresh();
  const a = useAction(() => post('/posts', { body: t, artistId: aid }), {
    done: 'Posted to your followers.',
    then: async () => {
      set('');
      await r('/public/artists', '/studio');
    },
  });
  return (
    <div className="max-w-2xl">
      <Head title="News" />
      <Form on={() => a.mutate()} className="mb-10 space-y-4">
        <Text label={`Post as ${d.artist.name}`} rows={4} value={t} on={set} required max={2000} />
        <Button type="submit" kind="main" busy={a.isPending}>
          Post
        </Button>
      </Form>
      {q.data?.posts.map((p: any) => (
        <div key={p.id} className="border-t border-line py-4">
          <p className="whitespace-pre-line">{p.body}</p>
          <p className="text-dim">{fmtTime(p.at)}</p>
        </div>
      ))}
    </div>
  );
}
export function Team() {
  const { aid } = useStudio();
  const q = useGet(`/studio/${aid}/team`);
  const [open, set] = useState(false),
    [v, s] = useState({ handle: '', title: '', permissions: [] as ArtistPermission[] });
  const r = useRefresh();
  const a = useAction(() => post(`/studio/${aid}/team`, v), {
    done: 'Team updated.',
    then: async () => {
      set(false);
      await r('/studio');
    },
  });
  const rm = useAction((u: string) => del(`/studio/${aid}/team/${u}`), { done: 'Removed.', then: () => r('/studio') });
  const edit = (x?: any) => {
    s(
      x
        ? { handle: x.person.handle, title: x.title, permissions: x.permissions }
        : { handle: '', title: '', permissions: [] },
    );
    set(true);
  };
  return (
    <>
      <Head title="Team" help="artist-team">
        <Button kind="main" onClick={() => edit()}>
          Add someone
        </Button>
      </Head>
      <Load q={q}>
        {(l) =>
          l.length ? (
            <ul className="border-b border-line">
              {l.map((x: any) => (
                <li key={x.id} className="flex flex-wrap items-center gap-4 border-t border-line py-4">
                  <Avatar p={x.person} />
                  <div className="min-w-0 flex-1">
                    <span className="font-semibold">{x.person.displayName}</span>, {x.title}
                    <p className="text-dim">
                      {x.permissions.map((p: ArtistPermission) => ARTIST_PERMISSIONS[p]).join('. ')}.
                    </p>
                  </div>
                  <Button onClick={() => edit(x)}>Edit</Button>
                  <Button kind="text" className="!text-bad" onClick={() => rm.mutate(x.id)}>
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="Just you so far">Add a manager or assistant and choose exactly what they can do.</Empty>
          )
        }
      </Load>
      {open && (
        <Modal title="Team member" close={() => set(false)}>
          <Form on={() => a.mutate()}>
            <Text
              label="Their Same Set handle"
              value={v.handle}
              on={(x) => s({ ...v, handle: x.toLowerCase() })}
              required
            />
            <Text
              label="Title"
              placeholder="Tour manager"
              value={v.title}
              on={(x) => s({ ...v, title: x })}
              required
              max={60}
            />
            <fieldset className="space-y-3">
              <legend className="mb-2 font-semibold">They can</legend>
              {ARTIST_PERMISSION_IDS.map((p) => (
                <Check
                  key={p}
                  label={ARTIST_PERMISSIONS[p]}
                  value={v.permissions.includes(p)}
                  on={(on) =>
                    s({ ...v, permissions: on ? [...v.permissions, p] : v.permissions.filter((x) => x !== p) })
                  }
                />
              ))}
            </fieldset>
            <Button type="submit" kind="main" busy={a.isPending} disabled={!v.permissions.length}>
              Save
            </Button>
          </Form>
        </Modal>
      )}
    </>
  );
}
export function StudioProfile() {
  const { aid, d } = useStudio();
  const a0 = d.artist;
  const [v, s] = useState({
    bio: a0.bio as string,
    genres: a0.genres as string[],
    links: a0.links as string[],
    discography: a0.discography as { title: string; year: number; link: string }[],
    photoId: a0.photoId as string | null,
    galleryIds: a0.galleryIds as string[],
  });
  const r = useRefresh();
  const a = useAction(() => put(`/studio/${aid}/profile`, v), {
    done: 'Profile saved.',
    then: () => r('/studio', '/public'),
  });
  const up = useAction(async (x: { f: File; k: 'photo' | 'gallery' }) => {
    const id = await upload(x.f, 'artist', { artistId: aid });
    s((p) => (x.k === 'photo' ? { ...p, photoId: id } : { ...p, galleryIds: [...p.galleryIds, id] }));
  });
  const file = (l: string, k: 'photo' | 'gallery') => (
    <label className="btn btn-side">
      {up.isPending ? 'Uploading' : l}
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={(e) => e.target.files?.[0] && up.mutate({ f: e.target.files[0], k })}
      />
    </label>
  );
  return (
    <div className="max-w-2xl">
      <Head title="Artist profile" />
      <Form on={() => a.mutate()} className="space-y-8">
        <Panel title="Photos">
          <p className="mb-4 text-dim">Only upload photos you own or have permission to use.</p>
          {v.photoId && <Photo id={v.photoId} alt="Artist photo" className="mb-4 max-h-64 rounded-xl" />}
          <div className="mb-4 grid grid-cols-4 gap-3">
            {v.galleryIds.map((i) => (
              <button
                type="button"
                key={i}
                aria-label="Remove gallery photo"
                onClick={() => s({ ...v, galleryIds: v.galleryIds.filter((x) => x !== i) })}
              >
                <Photo id={i} alt="" className="aspect-square w-full rounded-lg object-cover" />
              </button>
            ))}
          </div>
          <div className="flex gap-3">
            {file('Main photo', 'photo')}
            {file('Add to gallery', 'gallery')}
          </div>
        </Panel>
        <Text label="Biography" rows={6} value={v.bio} on={(x) => s({ ...v, bio: x })} required max={3000} />
        <Chips label="Genres" options={GENRES} value={v.genres} on={(x) => s({ ...v, genres: x })} max={6} />
        <TagInput label="Official links" value={v.links} on={(x) => s({ ...v, links: x })} max={8} />
        <fieldset>
          <legend className="mb-2 font-semibold">Discography</legend>
          {v.discography.map((x, i) => {
            const set = (y: object) =>
              s({ ...v, discography: v.discography.map((z, j) => (j === i ? { ...z, ...y } : z)) });
            return (
              <div key={i} className="mb-3 grid grid-cols-[1fr_6rem_auto] gap-2">
                <input
                  aria-label="Title"
                  className="field"
                  value={x.title}
                  onChange={(e) => set({ title: e.target.value })}
                />
                <input
                  aria-label="Year"
                  type="number"
                  className="field"
                  value={x.year}
                  onChange={(e) => set({ year: Number(e.target.value) })}
                />
                <Button kind="text" onClick={() => s({ ...v, discography: v.discography.filter((_, j) => j !== i) })}>
                  Remove
                </Button>
              </div>
            );
          })}
          <Button
            onClick={() =>
              s({ ...v, discography: [...v.discography, { title: '', year: new Date().getFullYear(), link: '' }] })
            }
          >
            Add release
          </Button>
        </fieldset>
        <Button type="submit" kind="main" busy={a.isPending || up.isPending}>
          Save profile
        </Button>
      </Form>
    </div>
  );
}
