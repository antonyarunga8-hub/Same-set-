import { collection, limitToLast, onSnapshot, orderBy, query, limit as lim, where } from 'firebase/firestore';
import { multiFactor, signOut, TotpMultiFactorGenerator, type TotpSecret } from 'firebase/auth';
import {
  BadgeCheck,
  Download,
  Flag,
  Heart,
  MessageSquare,
  Plus,
  ScanLine,
  Send,
  Share2,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useOutletContext, useParams, useSearchParams } from 'react-router';
import { GENRES, HUMOUR, PERSONALITY_QUESTIONS, type Settings } from '@same-set/core';
import { attendance, AuthLabel, downloadCard, Pass, Qr, type Card } from '../card';
import {
  auth,
  db,
  del,
  download,
  enablePush,
  fmtDate,
  fmtTime,
  ORIGIN,
  post,
  put,
  shareLink,
  upload,
  useAuth,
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
  Select,
  Stat,
  Tabs,
  TagInput,
  Text,
  useAction,
  useToast,
} from '../ui';
import { InPhase } from '../charts';
import { authError } from './auth';
import { EventRow, Scanner } from './public';

const useMine = () => useOutletContext<Me>();
export function Report({ type, id, close }: { type: string; id: string; close: () => void }) {
  const [r, sr] = useState('harassment');
  const [d, sd] = useState('');
  const a = useAction(() => post('/reports', { targetType: type, targetId: id, reason: r, details: d }), {
    done: 'Thank you. A moderator will look at it.',
    then: close,
  });
  return (
    <Modal title="Report" close={close}>
      <Form on={() => a.mutate()}>
        <Select
          label="What is wrong?"
          value={r}
          on={sr}
          options={[
            ['harassment', 'Harassment'],
            ['spam', 'Spam'],
            ['impersonation', 'Pretending to be someone'],
            ['hate', 'Hate'],
            ['sexual', 'Sexual content'],
            ['forgery', 'Fake autograph'],
            ['other', 'Something else'],
          ]}
        />
        <Text label="Details (optional)" rows={3} value={d} on={sd} max={1000} />
        <Button type="submit" kind="main" busy={a.isPending}>
          Send report
        </Button>
      </Form>
    </Modal>
  );
}

/** The line shown when a dashboard section is empty. It says so only once we know. */
const Quiet = ({ q, children }: { q: { isPending: boolean; error: unknown }; children: ReactNode }) => (
  <p className="text-dim" role={q.isPending ? 'status' : undefined}>
    {q.isPending ? 'Loading' : q.error ? 'This did not load. Reload to try again.' : children}
  </p>
);
export function Dashboard() {
  const me = useMine();
  const w = useGet<Card[]>('/wallet'),
    m = useGet('/matches'),
    ev = useGet('/public/events?when=upcoming'),
    f = useGet('/following'),
    cx = useGet('/connections'),
    feed = useGet('/feed');
  const [scan, setScan] = useState(false);
  const cards = w.data ?? [];
  const signed = cards.filter((c) => c.autographs.length);
  return (
    <>
      <Head title={`Hello, ${me.profile.displayName.split(' ')[0]}`}>
        <Button onClick={() => setScan(true)}>
          <ScanLine size={18} aria-hidden />
          Scan to get signed
        </Button>
        <Link className="btn btn-main" to="/app/wallet/new">
          <Plus size={18} aria-hidden />
          Add a concert
        </Link>
      </Head>
      {scan && <Scanner close={() => setScan(false)} />}
      <Load q={w}>
        {() =>
          cards.length ? (
            <div className="grid gap-8 md:grid-cols-[17rem_1fr]">
              <div>
                <Pass card={cards[0]!} to={`/app/wallet/${cards[0]!.id}`} live />
                <p className="mt-3 text-dim">Your latest concert</p>
              </div>
              <div className="space-y-8">
                <div className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
                  <Stat n={cards.length} label={cards.length === 1 ? 'concert' : 'concerts'} />
                  <Stat n={new Set(cards.map((c) => c.artistName.toLowerCase())).size} label="artists seen" />
                  <Stat n={signed.reduce((n, c) => n + c.autographs.length, 0)} label="autographs" />
                  <Stat
                    n={cx.data?.connections.filter((c: any) => c.status === 'accepted').length ?? 0}
                    label="connections"
                  />
                </div>
                <section>
                  <div className="mb-3 flex items-baseline justify-between">
                    <h2>Recent nights</h2>
                    <Link className="link" to="/app/wallet">
                      Open wallet
                    </Link>
                  </div>
                  <div className="grid grid-cols-3 gap-3 sm:gap-4">
                    {cards.slice(1, 4).map((c) => (
                      <Pass key={c.id} card={c} to={`/app/wallet/${c.id}`} />
                    ))}
                  </div>
                  {cards.length === 1 && <p className="text-dim">Add another concert and it will show up here.</p>}
                </section>
              </div>
            </div>
          ) : (
            <Empty
              title="Your wallet is empty"
              action={
                <Link className="btn btn-main" to="/app/wallet/new">
                  Add your first concert
                </Link>
              }
            >
              Start with the one you still talk about.
            </Empty>
          )
        }
      </Load>
      <div className="mt-12 grid gap-10 md:grid-cols-2">
        <section>
          <div className="mb-3 flex items-baseline justify-between">
            <h2>People like you</h2>
            <Link className="link" to="/app/people">
              See all
            </Link>
          </div>
          {m.data?.enabled === false ? (
            <p className="text-dim">
              Matching is off.{' '}
              <Link className="link" to="/app/settings">
                Turn it on
              </Link>{' '}
              to meet people who share your taste.
            </p>
          ) : m.data?.matches.length ? (
            m.data.matches.slice(0, 3).map((x: any) => (
              <Link key={x.person.uid} to={`/app/u/${x.person.handle}`} className="flex gap-3 py-2.5">
                <Avatar p={x.person} />
                <span>
                  <span className="font-semibold">{x.person.displayName}</span>
                  <span className="block text-dim">{x.reasons[0]}</span>
                </span>
              </Link>
            ))
          ) : (
            <Quiet q={m}>No matches yet. Adding favourite artists helps.</Quiet>
          )}
        </section>
        <section>
          <div className="mb-3 flex items-baseline justify-between">
            <h2>Coming up</h2>
            <Link className="link" to="/events">
              All concerts
            </Link>
          </div>
          {ev.data?.items.length ? (
            <ul className="border-b border-line">
              {ev.data.items.slice(0, 3).map((e: any) => (
                <EventRow key={e.id} e={e} />
              ))}
            </ul>
          ) : (
            <Quiet q={ev}>No upcoming concerts are listed yet.</Quiet>
          )}
        </section>
        <section>
          <h2 className="mb-3">Artists you follow</h2>
          {f.data?.length ? (
            <div className="flex flex-wrap gap-2">
              {f.data.map((a: any) => (
                <Link key={a.id} className="chip min-h-10" to={`/artists/${a.slug}`}>
                  {a.name}
                </Link>
              ))}
            </div>
          ) : (
            <Quiet q={f}>
              Follow an artist to get their news here.{' '}
              <Link className="link" to="/artists">
                Browse artists
              </Link>
            </Quiet>
          )}
        </section>
        <section>
          <div className="mb-3 flex items-baseline justify-between">
            <h2>From your people</h2>
            <Link className="link" to="/app/community">
              Open community
            </Link>
          </div>
          {feed.data?.length ? (
            feed.data.slice(0, 3).map((p: any) => (
              <div key={p.id} className="py-2">
                <span className="font-semibold">{p.artist?.name ?? p.author.displayName}</span>{' '}
                <span className="line-clamp-2">{p.body}</span>
              </div>
            ))
          ) : (
            <Quiet q={feed}>Posts from connections and artists appear here.</Quiet>
          )}
        </section>
      </div>
    </>
  );
}

// ---- wallet ----
export function Wallet() {
  const q = useGet<Card[]>('/wallet');
  const [s, setS] = useState(''),
    [cat, setCat] = useState(''),
    [only, setOnly] = useState(''),
    [sort, setSort] = useState('new'),
    [view, setView] = useState('cards');
  const remote = useGet('/editions/remote'),
    mine = useGet('/requests/mine');
  const refresh = useRefresh();
  const ask = useAction((id: string) => post(`/editions/${id}/request`), {
    done: 'Request sent to the artist.',
    then: () => refresh('/requests', '/editions'),
  });
  const waiting = (mine.data ?? []).filter((r: any) => r.status === 'pending');
  const open = (remote.data ?? []).filter(
    (e: any) => !(mine.data ?? []).some((r: any) => r.id.startsWith(`${e.id}_`) && r.status !== 'declined'),
  );
  const list = useMemo(() => {
    const t = s.toLowerCase();
    return (q.data ?? [])
      .filter(
        (c) =>
          (!t ||
            [c.artistName, c.concertName, c.venue, c.city, c.tour, c.memory.favouriteSong].some((x) =>
              x.toLowerCase().includes(t),
            )) &&
          (!cat || c.category === cat) &&
          (!only ||
            (only === 'favourite'
              ? c.favourite
              : only === 'signed'
                ? c.autographs.length > 0
                : c.attendance === 'station_verified')),
      )
      .sort((a, b) =>
        sort === 'artist'
          ? a.artistName.localeCompare(b.artistName)
          : sort === 'old'
            ? a.date.localeCompare(b.date)
            : b.date.localeCompare(a.date),
      );
  }, [q.data, s, cat, only, sort]);
  const years = [...new Set(list.map((c) => c.date.slice(0, 4)))];
  return (
    <>
      <Head title="Concert wallet" help="concert-wallet">
        <Link className="btn btn-main" to="/app/wallet/new">
          <Plus size={18} aria-hidden />
          Add a concert
        </Link>
      </Head>
      {(waiting.length > 0 || open.length > 0) && (
        <Panel title="Autograph requests" className="mb-8">
          {waiting.map((r: any) => (
            <p key={r.id} className="py-1.5">
              <strong>{r.editionName}</strong>, {r.eventTitle}.{' '}
              {r.method === 'station' ? (
                <>
                  Show this code at the table: <strong className="show text-xl tracking-widest">{r.code}</strong>
                </>
              ) : (
                'Waiting for the artist.'
              )}
            </p>
          ))}
          {open.map((e: any) => (
            <div key={e.id} className="flex flex-wrap items-center justify-between gap-3 py-2">
              <span>
                <strong>{e.name}</strong>, {e.eventTitle}. Open for remote signing.
              </span>
              <Button busy={ask.isPending} onClick={() => ask.mutate(e.id)}>
                Ask for an autograph
              </Button>
            </div>
          ))}
        </Panel>
      )}
      <Load q={q}>
        {(all) =>
          !all.length ? (
            <Empty
              title="No concerts yet"
              action={
                <Link className="btn btn-main" to="/app/wallet/new">
                  Add your first concert
                </Link>
              }
            >
              Old shows count. Add them from memory and they will be marked as self-reported.
            </Empty>
          ) : (
            <>
              <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-[1.4fr_1fr_1fr_1fr_auto]">
                <input
                  aria-label="Search your wallet"
                  placeholder="Search artist, place or song"
                  className="field col-span-2 lg:col-span-1"
                  value={s}
                  onChange={(e) => setS(e.target.value)}
                />
                <select aria-label="Collection" className="field" value={cat} onChange={(e) => setCat(e.target.value)}>
                  <option value="">All collections</option>
                  {[...new Set(all.map((c) => c.category))].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
                <select aria-label="Show" className="field" value={only} onChange={(e) => setOnly(e.target.value)}>
                  <option value="">All cards</option>
                  <option value="favourite">Favourites</option>
                  <option value="signed">With an autograph</option>
                  <option value="verified">Verified attendance</option>
                </select>
                <select aria-label="Sort" className="field" value={sort} onChange={(e) => setSort(e.target.value)}>
                  <option value="new">Newest first</option>
                  <option value="old">Oldest first</option>
                  <option value="artist">Artist A to Z</option>
                </select>
                <Tabs
                  label="View"
                  value={view}
                  on={setView}
                  items={[
                    ['cards', 'Cards'],
                    ['timeline', 'Timeline'],
                  ]}
                />
              </div>
              {!list.length ? (
                <Empty title="No cards match">Clear the search or choose another collection.</Empty>
              ) : view === 'cards' ? (
                sort === 'artist' ? (
                  <div className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 xl:grid-cols-4">
                    {list.map((c) => (
                      <Pass key={c.id} card={c} to={`/app/wallet/${c.id}`} />
                    ))}
                  </div>
                ) : (
                  years.map((y) => (
                    <section key={y} className="mb-10">
                      <h2 className="mb-4 tabular-nums">{y}</h2>
                      <div className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 xl:grid-cols-4">
                        {list
                          .filter((c) => c.date.startsWith(y))
                          .map((c) => (
                            <Pass key={c.id} card={c} to={`/app/wallet/${c.id}`} />
                          ))}
                      </div>
                    </section>
                  ))
                )
              ) : (
                <ol className="relative ml-2 border-l-2 border-line">
                  {list.map((c, i) => (
                    <li key={c.id} className="relative pb-9 pl-7">
                      <span
                        className="absolute -left-[9px] top-2 size-4 rounded-full border-4 border-bg bg-blue"
                        aria-hidden
                      />
                      {list[i - 1]?.date.slice(0, 4) !== c.date.slice(0, 4) && (
                        <p className="show mb-3 text-3xl">{c.date.slice(0, 4)}</p>
                      )}
                      <Link to={`/app/wallet/${c.id}`} className="group block">
                        <p className="text-dim">{fmtDate(c.date, { day: 'numeric', month: 'long' })}</p>
                        <h3 className="text-xl group-hover:underline">{c.artistName}</h3>
                        <p>{[c.concertName, c.venue, c.city].filter(Boolean).join(', ')}</p>
                        {c.memory.favouriteSong && (
                          <p className="text-dim">Song of the night: {c.memory.favouriteSong}</p>
                        )}
                        {c.memory.favouriteMoment && <p className="mt-2 max-w-[60ch]">{c.memory.favouriteMoment}</p>}
                      </Link>
                    </li>
                  ))}
                </ol>
              )}
            </>
          )
        }
      </Load>
    </>
  );
}
const blank = {
  eventId: null as string | null,
  artistName: '',
  concertName: '',
  tour: '',
  venue: '',
  city: '',
  country: '',
  date: '',
  category: 'Concert',
  favourite: false,
  visibility: 'private',
  autographImageId: null as string | null,
  memory: {
    favouriteMoment: '',
    favouriteSong: '',
    experience: '',
    friends: [] as string[],
    interactions: '',
    notes: '',
    photoIds: [] as string[],
  },
};
export function CardEditor() {
  const { id } = useParams();
  const q = useGet(id ? `/cards/${id}` : null);
  return id ? (
    <Load q={q}>{(c) => (c.mine ? <Editor start={c} /> : <Empty title="This is not your card" />)}</Load>
  ) : (
    <Editor />
  );
}
function Editor({ start }: { start?: Card }) {
  const [v, set] = useState(() =>
    start
      ? ({
          ...blank,
          ...Object.fromEntries(Object.keys(blank).map((k) => [k, start[k as keyof Card]])),
        } as typeof blank)
      : blank,
  );
  const go = useNavigate();
  const refresh = useRefresh();
  const locked = !!start && (!!start.eventId || start.autographs.length > 0);
  const f = (k: 'artistName' | 'concertName' | 'tour' | 'venue' | 'city' | 'country' | 'date' | 'category') => ({
    value: v[k],
    on: (x: string) => set((p) => ({ ...p, [k]: x })),
  });
  const m = (k: 'favouriteMoment' | 'favouriteSong' | 'experience' | 'interactions' | 'notes') => ({
    value: v.memory[k],
    on: (x: string) => set((p) => ({ ...p, memory: { ...p.memory, [k]: x } })),
  });
  const a = useAction(
    () => (start ? put(`/wallet/${start.id}`, v).then(() => ({ id: start.id })) : post('/wallet', v)),
    {
      done: 'Saved.',
      then: async (r) => {
        void refresh('/wallet', '/cards', '/matches');
        go(`/app/wallet/${r.id}`);
      },
    },
  );
  const pic = useAction(async (x: { files: FileList; kind: 'memory' | 'autograph' }) => {
    for (const file of [...x.files].slice(0, 12)) {
      const i = await upload(file, x.kind);
      set((p) =>
        x.kind === 'autograph'
          ? { ...p, autographImageId: i }
          : { ...p, memory: { ...p.memory, photoIds: [...p.memory.photoIds, i].slice(0, 12) } },
      );
    }
  });
  const input = (label: string, kind: 'memory' | 'autograph', multiple: boolean) => (
    <label className={`btn btn-side ${pic.isPending ? 'opacity-60' : ''}`}>
      {pic.isPending ? 'Uploading' : label}
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple={multiple}
        className="sr-only"
        onChange={(e) => e.target.files?.length && pic.mutate({ files: e.target.files, kind })}
      />
    </label>
  );
  return (
    <div>
      <Head
        title={start ? 'Edit card' : 'Add a concert'}
        help="concert-memories"
        intro={start ? undefined : 'Add what you remember. You can come back to it any time.'}
      />
      <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <aside
          className="mx-auto w-full max-w-[13rem] lg:sticky lg:top-8 lg:order-2 lg:max-w-none"
          aria-label="Card preview"
        >
          <Pass
            live
            card={{
              ...v,
              id: '',
              recordNo: start?.recordNo ?? 'YOUR-CARD',
              artistName: v.artistName.trim() || 'Artist name',
              concertName: v.concertName.trim() || 'Concert name',
              date: v.date || new Date().toISOString().slice(0, 10),
              attendance: start?.attendance ?? 'self_reported',
              autographs: start?.autographs ?? [],
            }}
          />
          <p className="mt-3 text-center text-dim">Your card, as you fill it in</p>
        </aside>
        <Form on={() => a.mutate()} className="space-y-8">
          <Panel title="The concert">
            {locked ? (
              <p className="text-dim">
                {v.artistName}, {v.concertName}, {fmtDate(v.date)}. These details come from the event, so they cannot be
                changed here.
              </p>
            ) : (
              <div className="space-y-5">
                <Text label="Artist" required max={120} {...f('artistName')} />
                <Text label="Concert name" required max={160} {...f('concertName')} />
                <div className="grid gap-5 sm:grid-cols-2">
                  <Text label="Date" type="date" required {...f('date')} />
                  <Text label="Tour (optional)" {...f('tour')} />
                  <Text label="Venue (optional)" {...f('venue')} />
                  <Text label="City (optional)" {...f('city')} />
                  <Text label="Country (optional)" {...f('country')} />
                </div>
              </div>
            )}
          </Panel>
          <Panel title="Your memory">
            <div className="space-y-5">
              <Text label="Favourite moment" rows={2} max={1000} {...m('favouriteMoment')} />
              <Text label="Favourite song performed" max={120} {...m('favouriteSong')} />
              <Text label="What it was like" rows={4} max={4000} {...m('experience')} />
              <TagInput
                label="Who you went with"
                value={v.memory.friends}
                on={(x) => set({ ...v, memory: { ...v.memory, friends: x } })}
                max={20}
              />
              <Text label="Did you meet the artist?" rows={2} {...m('interactions')} />
              <Text label="Private notes" rows={2} help="Only you ever see these." {...m('notes')} />
              <div>
                <p className="mb-2 font-semibold">Photos</p>
                {v.memory.photoIds.length > 0 && (
                  <div className="mb-3 grid grid-cols-3 gap-3">
                    {v.memory.photoIds.map((i) => (
                      <div key={i} className="relative">
                        <Photo id={i} alt="Your photo" className="aspect-square w-full rounded-xl object-cover" />
                        <button
                          type="button"
                          aria-label="Remove photo"
                          className="absolute right-1 top-1 grid size-9 place-items-center rounded-full bg-bg"
                          onClick={() =>
                            set({ ...v, memory: { ...v.memory, photoIds: v.memory.photoIds.filter((x) => x !== i) } })
                          }
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                {input('Add photos', 'memory', true)}
              </div>
            </div>
          </Panel>
          <Panel title="A paper autograph?">
            <p className="mb-4 text-dim">
              Add a photo of a signature you already have. It is labelled as fan-uploaded, because we cannot
              authenticate it.
            </p>
            {v.autographImageId && (
              <Photo id={v.autographImageId} alt="Your autograph photo" className="mb-4 max-h-60 rounded-xl" />
            )}
            {input(v.autographImageId ? 'Replace photo' : 'Add a photo', 'autograph', false)}
          </Panel>
          <Panel title="Keep it">
            <div className="space-y-5">
              <Text
                label="Collection"
                help="Group cards your way: Festivals, Tour 2026, With Dad."
                max={40}
                required
                {...f('category')}
              />
              <Select
                label="Who can see this card"
                value={v.visibility}
                on={(x) => set({ ...v, visibility: x })}
                options={[
                  ['private', 'Only me'],
                  ['connections', 'My connections'],
                  ['public', 'Anyone with the link'],
                ]}
              />
              <Check label="Favourite" value={v.favourite} on={(x) => set({ ...v, favourite: x })} />
            </div>
          </Panel>
          <div className="flex gap-3">
            <Button type="submit" kind="main" busy={a.isPending || pic.isPending}>
              Save card
            </Button>
            <Button onClick={() => go(-1)}>Cancel</Button>
          </div>
        </Form>
      </div>
    </div>
  );
}
export function CardPage() {
  const { id } = useParams();
  const q = useGet(`/cards/${id}`);
  const toast = useToast(),
    go = useNavigate(),
    refresh = useRefresh();
  const [ask, setAsk] = useState(false);
  const rm = useAction(() => del(`/wallet/${id}`), {
    done: 'Card removed.',
    then: async () => {
      void refresh('/wallet');
      go('/app/wallet');
    },
  });
  return (
    <Load q={q}>
      {(c: Card) => {
        const sig = c.autographs[0];
        const url = sig ? `${ORIGIN}/verify/${sig.id}` : null;
        const M = c.memory;
        return (
          <div className="grid items-start gap-10 md:grid-cols-[20rem_1fr]">
            <div className="mx-auto w-full max-w-[20rem] md:sticky md:top-6">
              <Pass card={c} live />
              <div className="mt-5 grid grid-cols-2 gap-3">
                <Link className="btn btn-main" to={`/app/wallet/${id}/edit`}>
                  Edit
                </Link>
                <Button onClick={() => void downloadCard(c, url)}>
                  <Download size={18} aria-hidden />
                  Download
                </Button>
                <Button
                  className="col-span-2"
                  onClick={async () => {
                    if (c.visibility === 'private')
                      return toast('This card is private. Edit it and choose who can see it first.', true);
                    if ((await shareLink(`${c.artistName}, ${c.concertName}`, `${ORIGIN}/cards/${id}`)) === 'copied')
                      toast('Link copied.');
                  }}
                >
                  <Share2 size={18} aria-hidden />
                  Share
                </Button>
              </div>
            </div>
            <div className="min-w-0 space-y-8">
              <header>
                <h1>{c.concertName}</h1>
                <p className="mt-2 text-lg">
                  {c.artistName}
                  {c.tour && `, ${c.tour}`}
                </p>
                <p className="text-dim">
                  {[c.venue, c.city, c.country].filter(Boolean).join(', ')}
                  {(c.venue || c.city) && '. '}
                  {fmtDate(c.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                </p>
              </header>
              <dl className="grid gap-5 border-y border-line py-5 sm:grid-cols-3">
                <div>
                  <dt className="text-dim">Attendance</dt>
                  <dd className={`font-semibold ${c.attendance === 'station_verified' ? 'text-good' : ''}`}>
                    {attendance(c)}
                  </dd>
                </div>
                <div>
                  <dt className="text-dim">Record</dt>
                  <dd className="font-semibold tabular-nums">{c.recordNo}</dd>
                </div>
                <div>
                  <dt className="text-dim">Visible to</dt>
                  <dd className="font-semibold">
                    {
                      { private: 'Only you', connections: 'Your connections', public: 'Anyone with the link' }[
                        c.visibility
                      ]
                    }
                  </dd>
                </div>
              </dl>
              {c.autographs.map((a) => (
                <Panel key={a.id} title="Autograph">
                  <div className="flex flex-wrap items-start gap-6">
                    <div className="min-w-0 flex-1 space-y-4">
                      <AuthLabel a={a.authenticity} />
                      <p>
                        {a.editionName}, number {a.editionNumber} of {a.editionLimit}. Signed {fmtTime(a.issuedAt)}.
                      </p>
                      {a.status === 'revoked' && (
                        <p className="font-semibold text-bad">
                          This autograph was revoked. Open the record to see why.
                        </p>
                      )}
                      <Link className="btn btn-side" to={`/verify/${a.id}`}>
                        <ShieldCheck size={18} aria-hidden />
                        Open verification record
                      </Link>
                    </div>
                    <Qr value={`${ORIGIN}/verify/${a.id}`} label="QR code for verifying this autograph" size={150} />
                  </div>
                </Panel>
              ))}
              {c.autographImageId && (
                <Panel title="Autograph photo">
                  <AuthLabel a="fan_uploaded" />
                  <Photo
                    id={c.autographImageId}
                    alt="Autograph photo you uploaded"
                    className="mt-4 max-h-80 rounded-xl"
                  />
                </Panel>
              )}
              {M.favouriteMoment && (
                <section>
                  <h2 className="mb-2">The moment</h2>
                  <p className="max-w-[60ch] whitespace-pre-line text-lg">{M.favouriteMoment}</p>
                </section>
              )}
              {M.favouriteSong && (
                <section>
                  <h2 className="mb-2">Song of the night</h2>
                  <p>{M.favouriteSong}</p>
                </section>
              )}
              {M.experience && (
                <section>
                  <h2 className="mb-2">What it was like</h2>
                  <p className="max-w-[65ch] whitespace-pre-line">{M.experience}</p>
                </section>
              )}
              {M.friends.length > 0 && (
                <section>
                  <h2 className="mb-2">With</h2>
                  <p>{M.friends.join(', ')}</p>
                </section>
              )}
              {M.interactions && (
                <section>
                  <h2 className="mb-2">Meeting the artist</h2>
                  <p className="whitespace-pre-line">{M.interactions}</p>
                </section>
              )}
              {M.photoIds.length > 0 && (
                <section>
                  <h2 className="mb-3">Photos</h2>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {M.photoIds.map((i) => (
                      <Photo
                        key={i}
                        id={i}
                        alt={`Your photo from ${c.concertName}`}
                        className="aspect-square w-full rounded-xl object-cover"
                      />
                    ))}
                  </div>
                </section>
              )}
              {M.notes && (
                <section>
                  <h2 className="mb-2">Private notes</h2>
                  <p className="whitespace-pre-line">{M.notes}</p>
                </section>
              )}
              {!M.favouriteMoment && !M.experience && !M.favouriteSong && (
                <p className="text-dim">
                  No memory written yet.{' '}
                  <Link className="link" to={`/app/wallet/${id}/edit`}>
                    Add one while it is fresh
                  </Link>
                  .
                </p>
              )}
              {!c.autographs.length && (
                <Button kind="text" className="!text-bad" onClick={() => setAsk(true)}>
                  Remove this card
                </Button>
              )}
            </div>
            {ask && (
              <Modal title="Remove this card?" close={() => setAsk(false)}>
                <p>The card and its memory will be deleted. This cannot be undone.</p>
                <div className="mt-6 flex justify-end gap-3">
                  <Button onClick={() => setAsk(false)}>Keep it</Button>
                  <Button kind="bad" busy={rm.isPending} onClick={() => rm.mutate()}>
                    Remove card
                  </Button>
                </div>
              </Modal>
            )}
          </div>
        );
      }}
    </Load>
  );
}
export function Sign() {
  const { id } = useParams();
  const [p] = useSearchParams();
  const [j, set] = useState<any>(null);
  const a = useAction(() => post(`/sign/${id}/join`, { token: p.get('t') ?? '' }), { then: set });
  const mine = useGet('/requests/mine', { refetchInterval: j ? 2500 : undefined });
  const r = mine.data?.find((x: any) => x.id === j?.id);
  const refresh = useRefresh();
  useEffect(() => {
    if (r?.status === 'issued') void refresh('/wallet');
  }, [r?.status]);
  return (
    <div className="mx-auto max-w-md text-center">
      {!j ? (
        <>
          <h1>Join the signing line</h1>
          <p className="my-6 text-dim">You will get a code to show the artist's team.</p>
          <Button kind="main" busy={a.isPending} onClick={() => a.mutate()}>
            Get my code
          </Button>
          {a.error && (
            <p role="alert" className="mt-5 text-bad">
              {a.error.message}
            </p>
          )}
        </>
      ) : r?.status === 'issued' ? (
        <>
          <BadgeCheck size={64} className="mx-auto text-good" aria-hidden />
          <h1 className="mt-4">Signed for you</h1>
          <p className="my-6 text-dim">
            {j.editionName}, {j.eventTitle}
          </p>
          <Link className="btn btn-main" to="/app/wallet">
            See it in your wallet
          </Link>
        </>
      ) : r?.status === 'declined' ? (
        <Empty title="This request was declined">{r.declineReason}</Empty>
      ) : (
        <>
          <h1>You are in line</h1>
          <p className="my-4">
            {j.editionName}, {j.eventTitle}
          </p>
          <p
            className="show my-8 rounded-[24px] bg-panel py-10 text-7xl tracking-[0.15em]"
            aria-label={`Your code is ${[...j.code].join(' ')}`}
          >
            {j.code}
          </p>
          <p className="text-dim" role="status">
            Show this code at {j.station}. Keep this page open.
          </p>
        </>
      )}
    </div>
  );
}

// ---- people ----
export function People() {
  const [tab, set] = useState('matches');
  const m = useGet('/matches'),
    c = useGet('/connections');
  const refresh = useRefresh();
  const act = useAction((x: [string, string]) => (x[0] === 'del' ? del(x[1]) : post(x[1])), {
    then: () => refresh('/connections', '/matches', '/feed'),
  });
  const list = c.data?.connections ?? [];
  const inc = list.filter((x: any) => x.status === 'pending' && x.incoming);
  return (
    <>
      <Head title="People" help="music-matching" />
      <div className="mb-8">
        <Tabs
          label="Section"
          value={tab}
          on={set}
          items={[
            ['matches', 'Matches'],
            ['requests', `Requests${inc.length ? ` (${inc.length})` : ''}`],
            ['connections', 'Connections'],
            ['blocked', 'Blocked'],
          ]}
        />
      </div>
      {tab === 'matches' && m.isPending ? (
        <div className="py-6 text-center">
          <InPhase />
          <p role="status" className="mt-5">
            Comparing what you chose to share with people who did the same
          </p>
        </div>
      ) : tab === 'matches' ? (
        <Load q={m}>
          {(d) =>
            !d.enabled ? (
              <Empty
                title="Matching is off"
                action={
                  <Link className="btn btn-main" to="/app/settings">
                    Choose what to match on
                  </Link>
                }
              >
                Nobody can find you until you turn it on, and you decide whether concerts, humour and concert style
                count.
              </Empty>
            ) : d.matches.length ? (
              <>
                <p className="mb-6 max-w-[65ch] text-dim">
                  Compared with {d.compared} {d.compared === 1 ? 'person who allows' : 'people who allow'} matching. A
                  score is an estimate of shared taste, not a judgement of anyone.{' '}
                  <Link className="link" to="/app/music/privacy">
                    Choose what counts
                  </Link>
                </p>
                <div className="grid gap-5 sm:grid-cols-2">
                  {d.matches.map((x: any) => (
                    <MatchCard
                      key={x.person.uid}
                      x={x}
                      busy={act.isPending}
                      connect={() => act.mutate(['post', `/connections/${x.person.uid}`])}
                    />
                  ))}
                </div>
              </>
            ) : (
              <Empty
                title="No matches yet"
                action={
                  <Link className="btn btn-side" to="/app/profile">
                    Add favourites
                  </Link>
                }
              >
                We only show people you truly share something with. More favourite artists and genres give you more
                chances.
              </Empty>
            )
          }
        </Load>
      ) : (
        <Load q={c}>
          {(d) => {
            const l =
              tab === 'blocked'
                ? d.blocked.map((p: any) => ({ person: p }))
                : tab === 'requests'
                  ? list.filter((x: any) => x.status === 'pending')
                  : list.filter((x: any) => x.status === 'accepted');
            return l.length ? (
              <ul className="border-b border-line">
                {l.map((x: any) => (
                  <li key={x.person.uid} className="flex flex-wrap items-center gap-4 border-t border-line py-4">
                    <Avatar p={x.person} />
                    <Link to={`/app/u/${x.person.handle}`} className="min-w-0 flex-1">
                      <span className="font-semibold">{x.person.displayName}</span>
                      <span className="block text-dim">@{x.person.handle}</span>
                    </Link>
                    {tab === 'blocked' ? (
                      <Button onClick={() => act.mutate(['del', `/blocks/${x.person.uid}`])}>Unblock</Button>
                    ) : tab === 'connections' ? (
                      <Link className="btn btn-side" to={`/app/messages/${x.person.uid}`}>
                        Message
                      </Link>
                    ) : x.incoming ? (
                      <>
                        <Button kind="main" onClick={() => act.mutate(['post', `/connections/${x.person.uid}/accept`])}>
                          Accept
                        </Button>
                        <Button onClick={() => act.mutate(['del', `/connections/${x.person.uid}`])}>Decline</Button>
                      </>
                    ) : (
                      <Button onClick={() => act.mutate(['del', `/connections/${x.person.uid}`])}>
                        Cancel request
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <Empty
                title={
                  { requests: 'No requests waiting', connections: 'No connections yet', blocked: 'Nobody is blocked' }[
                    tab
                  ]!
                }
              />
            );
          }}
        </Load>
      )}
    </>
  );
}
const DIM: Record<string, string> = {
  music: 'Music',
  concerts: 'Concerts',
  humour: 'Humour',
  personality: 'Concert style',
  listening: 'Listening',
  communities: 'Communities',
};
export function Bars({ d }: { d: { key: string; score: number }[] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-2">
      {d.map((x) => (
        <div key={x.key} className="contents">
          <dt className="text-dim">{DIM[x.key]}</dt>
          <dd className="contents">
            <span className="h-2 overflow-hidden rounded-full bg-raise">
              <span className="block h-full rounded-full bg-blue" style={{ width: `${Math.round(x.score * 100)}%` }} />
            </span>
            <span className="tabular-nums">{Math.round(x.score * 100)}%</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
function MatchCard({ x, connect, busy }: { x: any; connect: () => void; busy: boolean }) {
  return (
    <article className="panel flex flex-col p-5">
      <div className="flex items-center gap-4">
        <Avatar p={x.person} size={56} />
        <div className="min-w-0 flex-1">
          <Link to={`/app/u/${x.person.handle}`} className="font-semibold text-lg">
            {x.person.displayName}
          </Link>
          <p className="text-dim">
            @{x.person.handle}
            {x.mutual > 0 && `, ${x.mutual} mutual`}
          </p>
        </div>
        <p className="show text-3xl" aria-label={`${x.score} percent match`}>
          {x.score}%
        </p>
      </div>
      <ul className="my-5 list-disc space-y-1.5 pl-5">
        {x.reasons.map((r: string) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
      <div className="mt-auto">
        <Bars d={x.dimensions} />
        {x.tryArtists?.length > 0 && (
          <p className="mt-4 text-dim">
            They also like <span className="text-ink">{x.tryArtists.join(', ')}</span>. New to you?
          </p>
        )}
        {x.events?.map((e: any) => (
          <p key={e.id} className="mt-2">
            <Link className="link" to={`/events/${e.id}`}>
              {e.title}
            </Link>{' '}
            <span className="text-dim">{fmtDate(e.date)}</span>
          </p>
        ))}
        <Button kind="main" busy={busy} className="mt-5 w-full" onClick={connect}>
          Connect
        </Button>
      </div>
    </article>
  );
}
export function PersonPage() {
  const { handle } = useParams();
  const me = useMine();
  const q = useGet(`/people/${handle}`);
  const p = q.data;
  const self = p?.uid === me.uid;
  const m = useGet(p && !self ? `/matches/${p.uid}` : null),
    cx = useGet('/connections');
  const link = cx.data?.connections.find((c: any) => c.person.uid === p?.uid);
  const refresh = useRefresh(),
    go = useNavigate();
  const [rep, setRep] = useState(false);
  const con = useAction(() => post(`/connections/${p.uid}`), {
    done: 'Request sent.',
    then: () => refresh('/connections'),
  });
  const block = useAction(() => post(`/blocks/${p.uid}`), {
    done: 'Blocked. You will not see each other.',
    then: async () => {
      void refresh();
      go('/app/people');
    },
  });
  return (
    <Load q={q}>
      {(x) => (
        <>
          <header className="mb-8 flex flex-wrap items-center gap-5">
            <Avatar p={x} size={92} />
            <div className="min-w-0 flex-1">
              <h1>{x.displayName}</h1>
              <p className="mt-1 text-dim">
                @{x.handle}
                {x.city && `, ${x.city}`}
              </p>
            </div>
            {self ? (
              <Link className="btn btn-side" to="/app/profile">
                Edit profile
              </Link>
            ) : (
              <div className="flex flex-wrap gap-2">
                {link?.status === 'accepted' ? (
                  <Link className="btn btn-main" to={`/app/messages/${x.uid}`}>
                    Message
                  </Link>
                ) : link ? (
                  <span className="btn btn-side">Request {link.incoming ? 'received' : 'sent'}</span>
                ) : (
                  <Button kind="main" busy={con.isPending} onClick={() => con.mutate()}>
                    Connect
                  </Button>
                )}
                <Button onClick={() => setRep(true)} aria-label="Report this person">
                  <Flag size={17} />
                </Button>
                <Button kind="bad" busy={block.isPending} onClick={() => block.mutate()}>
                  Block
                </Button>
              </div>
            )}
          </header>
          {x.bio && <p className="mb-8 max-w-[60ch] whitespace-pre-line text-lg">{x.bio}</p>}
          {m.data?.reasons.length > 0 && (
            <Panel title={`${m.data.score}% match`} className="mb-8">
              <ul className="mb-5 list-disc space-y-1 pl-5">
                {m.data.reasons.map((r: string) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
              <Bars d={m.data.dimensions} />
            </Panel>
          )}
          <div className="mb-10 grid gap-8 sm:grid-cols-2">
            {[
              ['Favourite artists', x.favouriteArtists],
              ['Favourite songs', x.favouriteSongs],
              ['Genres', x.genres],
              ['Humour', x.humour],
            ].map(
              ([t, l]) =>
                l.length > 0 && (
                  <section key={t}>
                    <h2 className="mb-3">{t}</h2>
                    <div className="flex flex-wrap gap-2">
                      {l.map((i: string) => (
                        <span key={i} className="chip">
                          {i}
                        </span>
                      ))}
                    </div>
                  </section>
                ),
            )}
          </div>
          <More handle={x.handle} />
          {x.cards.length > 0 && (
            <section>
              <h2 className="mb-4">Concerts</h2>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
                {x.cards.map((c: any) => (
                  <Pass key={c.id} card={{ ...c, autographs: [] }} to={`/cards/${c.id}`} />
                ))}
              </div>
            </section>
          )}
          {rep && <Report type="user" id={x.uid} close={() => setRep(false)} />}
        </>
      )}
    </Load>
  );
}

/** Listening and learning this person chose to show. Nothing appears, not even a heading, when they have not. */
function More({ handle }: { handle: string }) {
  const mu = useGet(`/people/${handle}/music`).data,
    le = useGet(`/people/${handle}/learning`).data;
  return (
    <>
      {mu && Object.keys(mu).length > 2 && (
        <Panel title="Listening" className="mb-10">
          <dl className="grid gap-5 sm:grid-cols-2">
            {mu.hours !== undefined && (
              <div>
                <dt className="text-dim">Hours heard</dt>
                <dd className="show text-2xl">{mu.hours ?? 'Unknown'}</dd>
              </div>
            )}
            {(
              [
                ['artists', 'Top artists'],
                ['genres', 'Top genres'],
                ['discoveries', 'New to them'],
              ] as const
            ).map(
              ([k, l]) =>
                mu[k]?.length > 0 && (
                  <div key={k}>
                    <dt className="text-dim">{l}</dt>
                    <dd>{mu[k].join(', ')}</dd>
                  </div>
                ),
            )}
          </dl>
          <p className="mt-4 text-dim">
            {fmtDate(mu.from)} to {fmtDate(mu.to)}, counted from files they added.
          </p>
        </Panel>
      )}
      {le && (
        <Panel title="Music work" className="mb-10">
          <ul className="space-y-3">
            {le.items.map((i: any) => (
              <li key={i.id}>
                {i.link ? (
                  <a className="link" href={i.link} target="_blank" rel="noopener noreferrer">
                    {i.title}
                  </a>
                ) : (
                  <span className="font-semibold">{i.title}</span>
                )}
                <span className="block text-dim">{i.about || words(i.kind)}</span>
              </li>
            ))}
            {le.certificates.map((c: any) => (
              <li key={c.code}>
                <Link className="link" to={`/verify/certificate/${c.code}`}>
                  {c.subject}
                </Link>
                <span className="block text-dim">Same Set Academy certificate, {fmtDate(c.issuedAt)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}

// ---- messages (live) ----
export function Messages() {
  const { uid } = useParams();
  const me = useMine();
  const q = useGet('/conversations', { refetchInterval: 20_000 });
  const cur = q.data?.find((c: any) => c.person.uid === uid);
  const cx = useGet('/connections');
  const person = cur?.person ?? cx.data?.connections.find((c: any) => c.person.uid === uid)?.person;
  return (
    <>
      <div className={uid ? 'hidden md:block' : ''}>
        <Head title="Messages" help="messages-and-communities" />
      </div>
      <div className={`grid gap-6 ${uid || q.data?.length ? 'md:grid-cols-[17rem_1fr]' : ''}`}>
        <div className={uid ? 'hidden md:block' : ''}>
          <Load q={q}>
            {(l) =>
              l.length ? (
                <ul>
                  {l.map((c: any) => (
                    <li key={c.id}>
                      <Link
                        to={`/app/messages/${c.person.uid}`}
                        className={`flex items-center gap-3 rounded-xl px-3 py-3 ${c.person.uid === uid ? 'bg-raise' : 'hover:bg-raise'}`}
                      >
                        <Avatar p={c.person} />
                        <span className="min-w-0 flex-1">
                          <span className="flex justify-between gap-2">
                            <span className="truncate font-semibold">{c.person.displayName}</span>
                            {c.unread > 0 && (
                              <span className="rounded-full bg-blue px-2 text-sm font-bold text-on-blue">
                                {c.unread}
                              </span>
                            )}
                          </span>
                          <span className="block truncate text-dim">
                            {c.status === 'request' && c.incoming ? 'Message request' : c.preview}
                          </span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty
                  title="No messages yet"
                  action={
                    <Link className="btn btn-side" to="/app/people">
                      Find people
                    </Link>
                  }
                >
                  Messages open once you are connected with someone.
                </Empty>
              )
            }
          </Load>
        </div>
        {uid ? (
          person ? (
            <Thread key={uid} me={me} person={person} conv={cur} />
          ) : q.isPending || cx.isPending ? null : (
            <Empty title="You are not connected">Messages open once you are connected.</Empty>
          )
        ) : q.data?.length ? (
          <div className="hidden place-items-center text-dim md:grid">Choose a conversation.</div>
        ) : null}
      </div>
    </>
  );
}
function Thread({ me, person, conv }: { me: Me; person: any; conv: any }) {
  const cid = [me.uid, person.uid].sort().join('_');
  const [msgs, set] = useState<any[]>([]);
  const [t, setT] = useState('');
  const [rep, setRep] = useState<string | null>(null);
  const refresh = useRefresh(),
    go = useNavigate();
  const end = useRef<HTMLDivElement>(null);
  const exists = !!conv;
  const m = useGet(`/matches/${person.uid}`);
  const [ideas, setIdeas] = useState<string[] | null>(null);
  useEffect(() => {
    if (!exists) return;
    return onSnapshot(
      query(collection(db, `conversations/${cid}/messages`), orderBy('at'), limitToLast(100)),
      (s) => {
        set(s.docs.map((d) => ({ id: d.id, ...d.data() })));
        void post(`/conversations/${person.uid}/read`).then(() => refresh('/conversations'));
      },
      () => {},
    );
  }, [cid, exists]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' });
  }, [msgs.length]);
  const send = useAction(() => post(`/messages/${person.uid}`, { body: t }), {
    then: async () => {
      setT('');
      await refresh('/conversations');
    },
  });
  const answer = useAction((a: string) => post(`/conversations/${person.uid}/${a}`), {
    then: async () => {
      await refresh('/conversations');
    },
  });
  const ai = useAction(() => post(`/matches/${person.uid}/starters`), { then: (r) => setIdeas(r.starters) });
  const req = conv?.status === 'request' && conv.incoming;
  const starters = ideas ?? m.data?.starters ?? [];
  return (
    <section
      aria-label={`Conversation with ${person.displayName}`}
      className="panel flex h-[calc(100dvh-13rem)] min-h-96 flex-col md:h-[calc(100dvh-14.5rem-var(--strip,0px))]"
    >
      <header className="flex items-center gap-3 border-b border-line px-5 py-3">
        <button className="link md:hidden" onClick={() => go('/app/messages')}>
          Back
        </button>
        <Avatar p={person} size={38} />
        <Link to={`/app/u/${person.handle}`} className="font-semibold">
          {person.displayName}
        </Link>
      </header>
      <div className="flex-1 space-y-2 overflow-y-auto p-5" role="log" aria-live="polite">
        {msgs.map((x) => {
          const mine = x.from === me.uid;
          return (
            <div key={x.id} className={`group flex items-center gap-1 ${mine ? 'justify-end' : ''}`}>
              <div className={`max-w-[80%] rounded-2xl px-4 py-2 ${mine ? 'bg-blue text-on-blue' : 'bg-raise'}`}>
                <p className="whitespace-pre-line break-words">
                  {x.removed || x.deleted ? <em>Message removed</em> : x.body}
                </p>
                <p className="text-right text-xs opacity-80">{fmtTime(x.at)}</p>
              </div>
              {!mine && (
                <button
                  aria-label="Report message"
                  className="grid size-9 place-items-center text-dim opacity-0 focus:opacity-100 group-hover:opacity-100"
                  onClick={() => setRep(`${cid}/${x.id}`)}
                >
                  <Flag size={15} />
                </button>
              )}
            </div>
          );
        })}
        {!msgs.length && (
          <div className="space-y-3 text-center">
            <p className="text-dim">Say hello. {starters.length > 0 && 'These come from what you share:'}</p>
            {starters.map((s: string) => (
              <button
                key={s}
                className="chip mx-auto block max-w-full !rounded-2xl py-2 text-left"
                onClick={() => setT(s)}
              >
                {s}
              </button>
            ))}
            {me.settings.consent.ai && m.data?.reasons.length > 0 && (
              <Button kind="text" busy={ai.isPending} onClick={() => ai.mutate()}>
                Suggest others with AI
              </Button>
            )}
          </div>
        )}
        <div ref={end} />
      </div>
      {req ? (
        <div className="flex flex-wrap items-center gap-3 border-t border-line p-4">
          <p className="flex-1">{person.displayName} wants to message you.</p>
          <Button kind="main" onClick={() => answer.mutate('accept')}>
            Accept
          </Button>
          <Button onClick={() => answer.mutate('decline')}>Decline</Button>
        </div>
      ) : (
        <form
          className="flex items-end gap-2 border-t border-line p-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (t.trim()) send.mutate();
          }}
        >
          <textarea
            aria-label="Message"
            rows={1}
            maxLength={2000}
            className="field resize-none"
            value={t}
            onChange={(e) => setT(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                if (t.trim() && !send.isPending) send.mutate();
              }
            }}
          />
          <Button type="submit" kind="main" aria-label="Send" busy={send.isPending} className="!px-4">
            <Send size={18} />
          </Button>
        </form>
      )}
      {rep && <Report type="message" id={rep} close={() => setRep(null)} />}
    </section>
  );
}

// ---- community ----
export function Community() {
  const [cid, setCid] = useState('');
  const g = useGet('/communities'),
    feed = useGet(`/feed${cid ? `?community=${cid}` : ''}`),
    w = useGet<Card[]>('/wallet');
  const [t, setT] = useState(''),
    [card, setCard] = useState(''),
    [make, setMake] = useState(false);
  const refresh = useRefresh();
  const send = useAction(() => post('/posts', { body: t, cardId: card || null, communityId: cid || null }), {
    then: async () => {
      setT('');
      setCard('');
      await refresh('/feed');
    },
  });
  const join = useAction((x: [string, string]) => post(`/communities/${x[0]}/${x[1]}`), {
    then: async (_r) => {
      setCid('');
      await refresh('/communities');
    },
  });
  const cur = g.data?.find((x: any) => x.id === cid);
  const share = (w.data ?? []).filter((c) => c.visibility !== 'private');
  return (
    <>
      <Head title="Community" help="messages-and-communities" />
      <div className="grid gap-10 lg:grid-cols-[1fr_18rem]">
        <div className="min-w-0">
          {cur ? (
            <div className="mb-6">
              <h2>{cur.name}</h2>
              <p className="text-dim">{cur.about}</p>
              <details className="mt-2">
                <summary className="font-semibold">Guidelines</summary>
                <p className="mt-2 whitespace-pre-line">{cur.guidelines}</p>
              </details>
            </div>
          ) : null}
          <Form className="panel mb-8 space-y-3 p-5" on={() => send.mutate()}>
            <Text
              label={cur ? `Post to ${cur.name}` : 'Share with your connections'}
              rows={3}
              value={t}
              on={setT}
              required
              max={2000}
            />
            <div className="flex flex-wrap items-center gap-3">
              <select
                aria-label="Attach a card"
                className="field min-w-0 flex-1"
                value={card}
                onChange={(e) => setCard(e.target.value)}
              >
                <option value="">No card attached</option>
                {share.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.artistName}, {c.concertName}
                  </option>
                ))}
              </select>
              <Button type="submit" kind="main" busy={send.isPending}>
                Post
              </Button>
            </div>
          </Form>
          <Load q={feed}>
            {(l) =>
              l.length ? (
                <div className="space-y-5">
                  {l.map((p: any) => (
                    <Post key={p.id} p={p} />
                  ))}
                </div>
              ) : (
                <Empty title="Quiet in here">
                  Posts from {cur ? 'this community' : 'your connections and the artists you follow'} appear here.
                </Empty>
              )
            }
          </Load>
        </div>
        <aside>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3">
            <h2>Communities</h2>
            <Button kind="text" onClick={() => setMake(true)}>
              Start one
            </Button>
          </div>
          <button
            className={`block w-full rounded-xl px-3 py-2.5 text-left font-medium ${!cid ? 'bg-raise' : ''}`}
            onClick={() => setCid('')}
          >
            My feed
          </button>
          {g.data?.map((x: any) => (
            <div
              key={x.id}
              className={`flex items-center gap-2 rounded-xl px-3 py-2 ${cid === x.id ? 'bg-raise' : ''}`}
            >
              <button className="min-w-0 flex-1 text-left" disabled={!x.joined} onClick={() => setCid(x.id)}>
                <span className="block font-medium">{x.name}</span>
                <span className="text-dim">
                  {x.memberCount} {x.memberCount === 1 ? 'member' : 'members'}
                </span>
              </button>
              <Button kind="text" onClick={() => join.mutate([x.id, x.joined ? 'leave' : 'join'])}>
                {x.joined ? 'Leave' : 'Join'}
              </Button>
            </div>
          ))}
          {g.data?.length === 0 && <p className="px-3 text-dim">No communities yet. Start the first.</p>}
        </aside>
      </div>
      {make && <NewCommunity close={() => setMake(false)} />}
    </>
  );
}
function NewCommunity({ close }: { close: () => void }) {
  const [v, s] = useState({
    name: '',
    about: '',
    guidelines: 'Be kind. Stay on topic. No selling tickets above face value.',
  });
  const r = useRefresh();
  const a = useAction(() => post('/communities', v), {
    done: 'Community started.',
    then: async () => {
      await r('/communities');
      close();
    },
  });
  return (
    <Modal title="Start a community" close={close}>
      <Form on={() => a.mutate()}>
        <Text label="Name" value={v.name} on={(x) => s({ ...v, name: x })} required max={60} />
        <Text label="What it is about" rows={3} value={v.about} on={(x) => s({ ...v, about: x })} required max={500} />
        <Text
          label="Guidelines"
          rows={3}
          value={v.guidelines}
          on={(x) => s({ ...v, guidelines: x })}
          required
          max={1000}
        />
        <Button type="submit" kind="main" busy={a.isPending}>
          Start community
        </Button>
      </Form>
    </Modal>
  );
}
function Post({ p }: { p: any }) {
  const [open, set] = useState(false);
  const [t, setT] = useState('');
  const [rep, setRep] = useState(false);
  const q = useGet(open ? `/posts/${p.id}/comments` : null);
  const r = useRefresh();
  const like = useAction(() => post(`/posts/${p.id}/react`), { then: () => r('/feed') });
  const say = useAction(() => post(`/posts/${p.id}/comments`, { body: t }), {
    then: async () => {
      setT('');
      await r('/feed', `/posts/${p.id}`);
    },
  });
  const rm = useAction(() => del(`/posts/${p.id}`), { done: 'Post deleted.', then: () => r('/feed') });
  return (
    <article className="panel p-5">
      <header className="mb-3 flex items-center gap-3">
        {p.author ? (
          <>
            <Avatar p={p.author} size={40} />
            <Link className="font-semibold" to={`/app/u/${p.author.handle}`}>
              {p.author.displayName}
            </Link>
          </>
        ) : (
          <Link className="flex items-center gap-1.5 font-semibold" to={`/artists/${p.artist.slug}`}>
            {p.artist.name}
            <BadgeCheck size={17} aria-label="Verified artist" />
          </Link>
        )}
        <span className="text-dim">{fmtTime(p.at)}</span>
      </header>
      <p className="whitespace-pre-line break-words">{p.body}</p>
      {p.card && (
        <Link to={`/cards/${p.card.id}`} className="mt-4 block rounded-xl bg-raise px-4 py-3">
          <span className="font-semibold">{p.card.artistName}</span>
          <span className="block text-dim">
            {p.card.concertName}, {fmtDate(p.card.date)}
          </span>
        </Link>
      )}
      <footer className="mt-4 flex items-center gap-1">
        <Button kind="text" aria-pressed={p.reacted} aria-label={`Like, ${p.reactions}`} onClick={() => like.mutate()}>
          <Heart size={18} className={p.reacted ? 'fill-current' : ''} />
          {p.reactions}
        </Button>
        <Button kind="text" aria-expanded={open} aria-label={`Comments, ${p.comments}`} onClick={() => set(!open)}>
          <MessageSquare size={18} />
          {p.comments}
        </Button>
        <span className="flex-1" />
        {p.mine ? (
          <Button kind="text" aria-label="Delete post" busy={rm.isPending} onClick={() => rm.mutate()}>
            <Trash2 size={17} />
          </Button>
        ) : (
          <Button kind="text" aria-label="Report post" onClick={() => setRep(true)}>
            <Flag size={17} />
          </Button>
        )}
      </footer>
      {open && (
        <div className="mt-3 border-t border-line pt-4">
          {q.data?.map((c: any) => (
            <p key={c.id} className="mb-3">
              <span className="font-semibold">{c.author.displayName}</span> {c.body}
            </p>
          ))}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (t.trim()) say.mutate();
            }}
          >
            <input
              aria-label="Write a comment"
              placeholder="Write a comment"
              className="field"
              maxLength={1000}
              value={t}
              onChange={(e) => setT(e.target.value)}
            />
            <Button type="submit" busy={say.isPending}>
              Reply
            </Button>
          </form>
        </div>
      )}
      {rep && <Report type="post" id={p.id} close={() => setRep(false)} />}
    </article>
  );
}

export function Notifications() {
  const me = useMine();
  const [l, set] = useState<any[] | null>(null);
  useEffect(
    () =>
      onSnapshot(
        query(collection(db, 'notifications'), where('uid', '==', me.uid), orderBy('at', 'desc'), lim(50)),
        (s) => set(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
        () => set([]),
      ),
    [me.uid],
  );
  const a = useAction(() => post('/me/notifications/read'));
  return (
    <>
      <Head title="Notifications">
        {l?.some((n) => !n.read) && (
          <Button busy={a.isPending} onClick={() => a.mutate()}>
            Mark all as read
          </Button>
        )}
      </Head>
      {l?.length === 0 ? (
        <Empty title="Nothing new">Autographs, requests and replies will show up here.</Empty>
      ) : (
        <ul className="border-b border-line">
          {l?.map((n) => (
            <li key={n.id} className="border-t border-line">
              <Link to={n.link} className="flex gap-3 py-4">
                <span
                  className={`mt-2.5 size-2.5 shrink-0 rounded-full ${n.read ? '' : 'bg-blue'}`}
                  aria-label={n.read ? undefined : 'Unread'}
                />
                <span className="flex-1">
                  <span className={n.read ? '' : 'font-semibold'}>{n.title}</span>
                  <span className="block text-dim">{n.body}</span>
                </span>
                <span className="text-dim">{fmtTime(n.at)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export function ProfileEdit() {
  const me = useMine();
  const [v, set] = useState(me.profile);
  const r = useRefresh();
  const a = useAction(
    () =>
      put('/me/profile', {
        handle: v.handle,
        displayName: v.displayName,
        bio: v.bio,
        city: v.city,
        photoId: v.photoId,
        favouriteArtists: v.favouriteArtists,
        favouriteSongs: v.favouriteSongs,
        genres: v.genres,
        humour: v.humour,
        personality: v.personality,
      }),
    { done: 'Profile saved.', then: () => r('/me', '/matches', '/people') },
  );
  const pic = useAction((f: File) => upload(f, 'profile'), { then: (i) => set((p) => ({ ...p, photoId: i })) });
  return (
    <div className="max-w-2xl">
      <Head title="Your profile" help="getting-started">
        <Link className="btn btn-side" to={`/app/u/${me.profile.handle}`}>
          View profile
        </Link>
      </Head>
      <Form on={() => a.mutate()} className="space-y-8">
        <Panel title="You">
          <div className="space-y-5">
            <div className="flex items-center gap-5">
              <Avatar p={v} size={84} />
              <label className="btn btn-side">
                {pic.isPending ? 'Uploading' : 'Change photo'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => e.target.files?.[0] && pic.mutate(e.target.files[0])}
                />
              </label>
            </div>
            <Text label="Name" value={v.displayName} on={(x) => set({ ...v, displayName: x })} required max={60} />
            <Text
              label="Handle"
              value={v.handle}
              on={(x) => set({ ...v, handle: x.toLowerCase() })}
              required
              max={24}
            />
            <Text label="About you" rows={3} value={v.bio} on={(x) => set({ ...v, bio: x })} max={500} />
            <Text label="City (optional)" value={v.city} on={(x) => set({ ...v, city: x })} max={80} />
          </div>
        </Panel>
        <Panel title="Your music">
          <div className="space-y-6">
            <TagInput
              label="Favourite artists"
              value={v.favouriteArtists}
              on={(x) => set({ ...v, favouriteArtists: x })}
            />
            <TagInput label="Favourite songs" value={v.favouriteSongs} on={(x) => set({ ...v, favouriteSongs: x })} />
            <Chips
              label="Genres"
              options={GENRES}
              value={v.genres}
              on={(x) => set({ ...v, genres: x as typeof v.genres })}
              max={12}
            />
          </div>
        </Panel>
        <Panel title="Your humour">
          <Chips
            label="What makes you laugh?"
            options={HUMOUR}
            value={v.humour}
            on={(x) => set({ ...v, humour: x as typeof v.humour })}
          />
          <p className="mt-3 text-dim">Only used for matching if you switch it on in Settings.</p>
        </Panel>
        <Panel title="Your concert style">
          <p className="mb-5 text-dim">
            Optional. Answer as many as you like. These compare how you like to go to shows, nothing more.
          </p>
          <div className="space-y-6">
            {PERSONALITY_QUESTIONS.map((q) => (
              <fieldset key={q.id}>
                <legend className="sr-only">
                  {q.low} or {q.high}
                </legend>
                <div className="flex justify-between gap-4">
                  <span>{q.low}</span>
                  <span className="text-right">{q.high}</span>
                </div>
                <div className="mt-2 flex justify-between">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <label key={n} className="grid size-11 cursor-pointer place-items-center">
                      <input
                        type="radio"
                        name={q.id}
                        className="size-6 accent-[var(--blue)]"
                        aria-label={`${n} of 5 towards ${q.high}`}
                        checked={v.personality[q.id] === n}
                        onChange={() => set({ ...v, personality: { ...v.personality, [q.id]: n } })}
                      />
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
            {Object.keys(v.personality).length > 0 && (
              <Button kind="text" onClick={() => set({ ...v, personality: {} })}>
                Clear answers
              </Button>
            )}
          </div>
        </Panel>
        <Button type="submit" kind="main" busy={a.isPending || pic.isPending}>
          Save profile
        </Button>
      </Form>
    </div>
  );
}
export function SettingsPage() {
  const me = useMine();
  const [v, set] = useState<Settings>(me.settings);
  const r = useRefresh();
  const [gone, setGone] = useState(false),
    [word, setWord] = useState('');
  const a = useAction(() => put('/me/settings', v), { done: 'Settings saved.', then: () => r('/me', '/matches') });
  const push = useAction(enablePush, { done: (m) => m });
  const bye = useAction(() => del('/me'), { then: () => signOut(auth) });
  const c = (k: 'marketing' | 'analytics' | 'ai') => ({
    value: v.consent[k],
    on: (x: boolean) => set({ ...v, consent: { ...v.consent, [k]: x } }),
  });
  const n = (k: 'autographs' | 'social' | 'events') => ({
    value: v.notify[k],
    on: (x: boolean) => set({ ...v, notify: { ...v.notify, [k]: x } }),
  });
  return (
    <div className="max-w-2xl">
      <Head title="Settings" help="privacy-and-your-data" />
      <Form on={() => a.mutate()} className="space-y-8">
        <Panel title="Who sees you">
          <div className="space-y-5">
            <Select
              label="Profile"
              value={v.profileVisibility}
              on={(x) => set({ ...v, profileVisibility: x as Settings['profileVisibility'] })}
              options={[
                ['private', 'Only me'],
                ['connections', 'My connections'],
                ['public', 'Anyone'],
              ]}
            />
            <Select
              label="Messages"
              value={v.messagesFrom}
              on={(x) => set({ ...v, messagesFrom: x as Settings['messagesFrom'] })}
              options={[
                ['connections', 'Connections only'],
                ['requests', 'Connections, and one request from others'],
              ]}
            />
          </div>
        </Panel>
        <Panel title="Matching">
          <div className="space-y-4">
            <Check
              label="Show me to people who share my music"
              help="Uses your favourite artists, songs and genres. Off means nobody can discover you."
              value={v.discoverable}
              on={(x) => set({ ...v, discoverable: x })}
            />
            <Check
              label="Also compare concerts"
              help="Lets matches know you were at the same show, and lists you under concerts you saved."
              disabled={!v.discoverable}
              value={v.matchOnConcerts}
              on={(x) => set({ ...v, matchOnConcerts: x })}
            />
            <Check
              label="Also compare humour"
              disabled={!v.discoverable}
              value={v.matchOnHumour}
              on={(x) => set({ ...v, matchOnHumour: x })}
            />
            <Check
              label="Also compare concert style"
              disabled={!v.discoverable}
              value={v.matchOnPersonality}
              on={(x) => set({ ...v, matchOnPersonality: x })}
            />
            <p>
              <Link className="link" to="/app/music/privacy">
                Connected music, listening and who can find you
              </Link>
            </p>
          </div>
        </Panel>
        <Panel title="Notifications">
          <div className="space-y-4">
            <Check label="Autographs" {...n('autographs')} />
            <Check label="Connections and messages" {...n('social')} />
            <Check label="Concert reminders" {...n('events')} />
            <Button busy={push.isPending} onClick={() => push.mutate()}>
              Turn on push for this device
            </Button>
          </div>
        </Panel>
        <Panel title="Consent">
          <div className="space-y-4">
            <Check label="Send me news and offers" {...c('marketing')} />
            <Check label="Measure how I use the app" {...c('analytics')} />
            <Check
              label="Let me use AI features"
              help="Shared interests, never your messages or notes, are sent to our AI provider when you ask for conversation ideas."
              {...c('ai')}
            />
          </div>
        </Panel>
        <Button type="submit" kind="main" busy={a.isPending}>
          Save settings
        </Button>
      </Form>
      <div className="mt-8 space-y-8">
        <TwoStep />
        <Panel title="Your data">
          <div className="flex flex-wrap gap-3">
            <DataButton />
            <Button kind="bad" onClick={() => setGone(true)}>
              Delete my account
            </Button>
          </div>
        </Panel>
      </div>
      {gone && (
        <Modal title="Delete your account?" close={() => setGone(false)}>
          <p>
            Your profile, wallet, photos, posts and messages will be deleted. Issued autographs stay verifiable but no
            longer point to you. This cannot be undone.
          </p>
          <div className="mt-5">
            <Form on={() => bye.mutate()}>
              <Text label={`Type ${me.profile.handle} to confirm`} value={word} on={setWord} auto="off" />
              <div className="flex justify-end gap-3">
                <Button onClick={() => setGone(false)}>Keep my account</Button>
                <Button type="submit" kind="bad" disabled={word !== me.profile.handle} busy={bye.isPending}>
                  Delete forever
                </Button>
              </div>
            </Form>
          </div>
        </Modal>
      )}
    </div>
  );
}
function DataButton() {
  const a = useAction(() => download('/me/export', 'same-set-export.json'));
  return (
    <Button busy={a.isPending} onClick={() => a.mutate()}>
      Download my data
    </Button>
  );
}
function TwoStep() {
  const { user } = useAuth();
  const [s, set] = useState<TotpSecret | null>(null);
  const [code, setCode] = useState('');
  const on = user ? multiFactor(user).enrolledFactors : [];
  const begin = useAction(async () => {
    try {
      set(await TotpMultiFactorGenerator.generateSecret(await multiFactor(user!).getSession()));
    } catch (e) {
      throw authError(e);
    }
  });
  const finish = useAction(
    async () => {
      try {
        await multiFactor(user!).enroll(
          TotpMultiFactorGenerator.assertionForEnrollment(s!, code.trim()),
          'Authenticator app',
        );
      } catch (e) {
        throw authError(e);
      }
    },
    { done: 'Two-step verification is on. Sign in again to use staff tools.', then: () => set(null) },
  );
  return (
    <Panel title="Two-step verification">
      {on.length ? (
        <p className="text-good">On, using {on[0]!.displayName ?? 'an authenticator app'}.</p>
      ) : s ? (
        <Form on={() => finish.mutate()}>
          <Qr
            value={s.generateQrCodeUrl(user!.email ?? '', 'Same Set')}
            label="QR code for your authenticator app"
            size={180}
          />
          <p>
            Or type this key: <code className="break-all">{s.secretKey}</code>
          </p>
          <Text label="6-digit code" value={code} on={setCode} required max={6} auto="one-time-code" />
          <Button type="submit" kind="main" busy={finish.isPending}>
            Turn on
          </Button>
        </Form>
      ) : (
        <>
          <p className="mb-4 text-dim">
            Use an authenticator app as well as your password. Required for the Same Set team.
          </p>
          <Button busy={begin.isPending} onClick={() => begin.mutate()}>
            Set up
          </Button>
        </>
      )}
    </Panel>
  );
}
export function Support() {
  const q = useGet('/tickets');
  const [v, s] = useState({ subject: '', category: 'account', body: '' });
  const r = useRefresh();
  const a = useAction(() => post('/tickets', v), {
    done: 'Sent. We will reply here.',
    then: async () => {
      s({ subject: '', category: 'account', body: '' });
      await r('/tickets');
    },
  });
  return (
    <>
      <Head title="Support" intro="Most answers are in the guides.">
        <Link className="btn btn-side" to="/help">
          Open help
        </Link>
      </Head>
      <div className="grid gap-8 md:grid-cols-2">
        <Panel title="Ask us">
          <Form on={() => a.mutate()}>
            <Text label="Subject" value={v.subject} on={(x) => s({ ...v, subject: x })} required max={160} />
            <Select
              label="About"
              value={v.category}
              on={(x) => s({ ...v, category: x })}
              options={['account', 'autograph', 'artist', 'event', 'privacy', 'other'].map(
                (x) => [x, words(x)] as const,
              )}
            />
            <Text label="What happened?" rows={5} value={v.body} on={(x) => s({ ...v, body: x })} required max={4000} />
            <Button type="submit" kind="main" busy={a.isPending}>
              Send
            </Button>
          </Form>
        </Panel>
        <section>
          <h2 className="mb-4">Your requests</h2>
          {q.data?.length ? (
            q.data.map((t: any) => (
              <details key={t.id} className="border-t border-line py-4">
                <summary>
                  <span className="font-semibold">{t.subject}</span>{' '}
                  <span className="text-dim">
                    {words(t.status)}, {fmtDate(t.createdAt)}
                  </span>
                </summary>
                <p className="mt-3 whitespace-pre-line">{t.body}</p>
                {t.reply && (
                  <p className="mt-3 whitespace-pre-line rounded-xl bg-raise p-4">
                    <strong>Support:</strong> {t.reply}
                  </p>
                )}
              </details>
            ))
          ) : (
            <p className="text-dim">You have not asked anything yet.</p>
          )}
        </section>
      </div>
    </>
  );
}
