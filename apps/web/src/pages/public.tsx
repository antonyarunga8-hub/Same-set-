import { BadgeCheck, MapPin, Search, Share2, ShieldAlert, ShieldCheck, ShieldX, Ticket } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import type { Authenticity } from '@same-set/core';
import { Symbol } from '../brand';
import { AuthLabel, Ink, Pass, StageArt, type Card } from '../card';
import { fmtDate, fmtTime, get, ORIGIN, post, shareLink, today, useAuth, useGet, useRefresh, words } from '../lib';
import {
  Avatar,
  Button,
  Empty,
  Form,
  Head,
  Load,
  Markdown,
  Modal,
  Panel,
  Photo,
  Tabs,
  Text,
  useAction,
  useToast,
} from '../ui';

const SAMPLE: Card = {
  id: '',
  recordNo: 'YOUR-CARD',
  eventId: null,
  artistName: 'Your favourite band',
  concertName: 'The night you still talk about',
  tour: '',
  venue: 'Your venue',
  city: 'your city',
  country: '',
  date: today(),
  category: 'Concert',
  favourite: true,
  visibility: 'public',
  attendance: 'self_reported',
  autographImageId: null,
  autographs: [],
  memory: {
    favouriteMoment: '',
    favouriteSong: '',
    experience: '',
    friends: [],
    interactions: '',
    notes: '',
    photoIds: [],
  },
};
export function Home() {
  const cms = useGet('/public/content/home');
  const c = cms.data;
  useEffect(() => {
    document.title = c?.seoTitle || 'Same Set: your music, your people, your history';
  }, [c]);
  return (
    <div className="space-y-24">
      <section className="grid items-center gap-12 pt-4 lg:grid-cols-[1.25fr_1fr] lg:pt-10">
        <div>
          <h1 className="!text-[clamp(2.1rem,1.2rem+3.6vw,4rem)]">
            {c?.title ??
              ['Your music.', 'Your people.', 'Your history.'].map((x) => (
                <span key={x} className="block">
                  {x}{' '}
                </span>
              ))}
          </h1>
          <p className="mt-6 max-w-[44ch] text-xl text-dim">
            {c?.summary ||
              'Keep every concert you have been to. Collect autographs you can prove are real. Meet the people who were singing along.'}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/register" className="btn btn-main px-7">
              Start your wallet
            </Link>
            <Link to="/events" className="btn btn-side px-7">
              Find a concert
            </Link>
          </div>
        </div>
        <div className="mx-auto w-full max-w-[360px] rotate-3">
          <Pass card={SAMPLE} live />
        </div>
      </section>
      {c?.body && <Markdown text={c.body} />}
      <section className="grid gap-10 md:grid-cols-3">
        {[
          [
            'A card for every night',
            'Artist, venue, date, and the part only you remember. Add shows from last week or twenty years ago.',
            '/help/concert-wallet',
            'How the wallet works',
          ],
          [
            'Autographs you can check',
            'The artist signs on screen. The record is sealed, so anyone with the QR code can see whether it is genuine.',
            '/help/verifying-autographs',
            'How verification works',
          ],
          [
            'People with your taste',
            'Turn matching on and see who shares your artists, your concerts and your sense of humour, and exactly why.',
            '/help/music-matching',
            'How matching works',
          ],
        ].map(([t, b, to, l]) => (
          <div key={t}>
            <h2>{t}</h2>
            <p className="mt-3 text-dim">{b}</p>
            <Link to={to!} className="link mt-3 inline-block">
              {l}
            </Link>
          </div>
        ))}
      </section>
      <section className="relative isolate overflow-hidden rounded-[28px] bg-[#070b1a] px-6 py-14 text-white sm:px-12">
        <StageArt seed="artists-stage" wide />
        <h2 className="!text-4xl">Artists: sign for everyone who waited</h2>
        <p className="mt-4 max-w-[46ch] text-lg text-white/85">
          Run a signing table with one QR code, set the size of each edition, and keep a record of every signature you
          give.
        </p>
        <Link to="/studio/apply" className="btn mt-7 bg-white text-[#060914]">
          Apply as an artist
        </Link>
      </section>
    </div>
  );
}

const SOURCE: Record<string, string> = {
  verified: 'Posted by the artist or checked by Same Set',
  partner: 'From an official ticketing partner',
  community: 'Sent in by a fan, not confirmed by the artist',
};
export function Events() {
  const [q, setQ] = useState('');
  const [term, setTerm] = useState('');
  const [when, setWhen] = useState('upcoming');
  const [source, setSource] = useState('');
  const [more, setMore] = useState<any[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [submit, setSubmit] = useState(false);
  const { user } = useAuth();
  useEffect(() => {
    const t = setTimeout(() => setTerm(q), 300);
    return () => clearTimeout(t);
  }, [q]);
  const base = `/public/events?when=${when}&source=${source}&q=${encodeURIComponent(term)}`;
  const r = useGet(base);
  useEffect(() => {
    setMore([]);
    setNext(r.data?.next ?? null);
  }, [r.data]);
  const load = useAction(() => get(`${base}&after=${encodeURIComponent(next!)}`), {
    then: (d) => {
      setMore([...more, ...d.items]);
      setNext(d.next);
    },
  });
  return (
    <>
      <Head title="Concerts" intro="Every listing says where it came from." help="finding-concerts">
        {user && <Button onClick={() => setSubmit(true)}>Send in a concert</Button>}
      </Head>
      <div className="mb-8 grid gap-4 md:grid-cols-[1fr_auto_auto] md:items-end">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-dim" size={18} aria-hidden />
          <input
            aria-label="Search artist, venue or city"
            placeholder="Artist, venue or city"
            className="field !pl-11"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <Tabs
          label="When"
          value={when}
          on={setWhen}
          items={[
            ['upcoming', 'Upcoming'],
            ['past', 'Past'],
          ]}
        />
        <select
          aria-label="Source"
          className="field md:w-52"
          value={source}
          onChange={(e) => setSource(e.target.value)}
        >
          <option value="">All sources</option>
          <option value="verified">Verified</option>
          <option value="partner">Ticketing partner</option>
          <option value="community">Sent in by fans</option>
        </select>
      </div>
      <Load q={r}>
        {(d) =>
          d.items.length ? (
            <>
              <ul className="border-b border-line">
                {[...d.items, ...more].map((e: any) => (
                  <EventRow key={e.id} e={e} />
                ))}
              </ul>
              {next && (
                <div className="mt-6 text-center">
                  <Button busy={load.isPending} onClick={() => load.mutate()}>
                    Show more
                  </Button>
                </div>
              )}
            </>
          ) : (
            <Empty title={term ? `No concerts match "${term}"` : 'No concerts listed yet'}>
              {term
                ? 'Try the artist or the city on its own.'
                : 'Listings appear once artists, partners or fans add them and they are checked.'}
            </Empty>
          )
        }
      </Load>
      {submit && <SubmitEvent close={() => setSubmit(false)} />}
    </>
  );
}
export function EventRow({ e }: { e: any }) {
  return (
    <li className="border-t border-line">
      <Link
        to={`/events/${e.id}`}
        className="grid grid-cols-[4.5rem_1fr] items-center gap-4 py-4 hover:bg-raise sm:grid-cols-[6rem_1fr_auto] sm:px-3"
      >
        <div>
          <div className="show text-3xl">{fmtDate(e.date, { day: 'numeric' })}</div>
          <div className="text-dim">{fmtDate(e.date, { month: 'short', year: 'numeric' })}</div>
        </div>
        <div className="min-w-0">
          <h3>{e.artistName}</h3>
          <p className="text-dim">
            {e.title}
            {e.venueName && `, ${e.venueName}`}, {e.city}
          </p>
        </div>
        <span
          className={`col-start-2 sm:col-auto ${e.source === 'community' ? 'text-lamp' : e.status === 'cancelled' ? 'text-bad' : 'text-good'}`}
        >
          {e.status === 'cancelled'
            ? 'Cancelled'
            : e.source === 'community'
              ? 'Not confirmed'
              : e.source === 'partner'
                ? 'Partner listing'
                : 'Verified'}
        </span>
      </Link>
    </li>
  );
}
function SubmitEvent({ close }: { close: () => void }) {
  const [v, s] = useState({
    artistName: '',
    title: '',
    venueName: '',
    city: '',
    country: '',
    date: '',
    ticketUrl: '',
    description: '',
  });
  const f = (k: keyof typeof v) => ({ value: v[k], on: (x: string) => s({ ...v, [k]: x }) });
  const a = useAction(() => post('/events/submit', v), {
    done: 'Thank you. We check every listing before it appears.',
    then: close,
  });
  return (
    <Modal title="Send in a concert" close={close}>
      <Form on={() => a.mutate()}>
        <Text label="Artist" required max={120} {...f('artistName')} />
        <Text label="Concert name" required max={160} {...f('title')} />
        <Text label="Venue" required {...f('venueName')} />
        <div className="grid gap-5 sm:grid-cols-2">
          <Text label="City" required {...f('city')} />
          <Text label="Country" required {...f('country')} />
        </div>
        <Text label="Date" type="date" required {...f('date')} />
        <Text label="Official ticket link (optional)" type="url" placeholder="https://" {...f('ticketUrl')} />
        <Button type="submit" kind="main" busy={a.isPending} className="w-full">
          Send for review
        </Button>
      </Form>
    </Modal>
  );
}
export function EventPage() {
  const { id } = useParams();
  const q = useGet(`/public/events/${id}`);
  const { user } = useAuth();
  const go = useNavigate();
  const toast = useToast();
  const refresh = useRefresh();
  const fans = useGet(user ? `/events/${id}/fans` : null);
  const add = useAction(
    (e: any) => post('/wallet', { eventId: e.id, artistName: e.artistName, concertName: e.title, date: e.date }),
    {
      done: 'Saved to your wallet.',
      then: async (r) => {
        void refresh('/wallet', '/events/', '/public/events/');
        go(`/app/wallet/${r.id}`);
      },
    },
  );
  return (
    <Load q={q}>
      {(e) => (
        <>
          <div className="relative isolate mb-10 overflow-hidden rounded-[28px] bg-[#070b1a] px-6 pb-10 pt-32 text-white sm:px-10">
            <StageArt seed={e.id} wide />
            <h1>{e.artistName}</h1>
            <p className="mt-3 text-xl text-white/90">{e.title}</p>
          </div>
          <div className="grid gap-10 md:grid-cols-[1fr_20rem]">
            <div className="space-y-6">
              <dl className="grid gap-4 sm:grid-cols-2">
                <div>
                  <dt className="text-dim">When</dt>
                  <dd className="text-lg font-semibold">
                    {fmtDate(e.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                    {e.startTime && `, ${e.startTime}`}
                  </dd>
                </div>
                <div>
                  <dt className="text-dim">Where</dt>
                  <dd className="flex gap-1.5 text-lg font-semibold">
                    <MapPin size={18} className="mt-1.5 shrink-0" aria-hidden />
                    {[e.venueName, e.city, e.country].filter(Boolean).join(', ')}
                  </dd>
                </div>
                {e.tour && (
                  <div>
                    <dt className="text-dim">Tour</dt>
                    <dd className="font-semibold">{e.tour}</dd>
                  </div>
                )}
                {e.status !== 'published' && (
                  <div>
                    <dt className="text-dim">Status</dt>
                    <dd className={`font-semibold ${e.status === 'cancelled' ? 'text-bad' : ''}`}>{words(e.status)}</dd>
                  </div>
                )}
              </dl>
              {e.description && <p className="max-w-[65ch] whitespace-pre-line">{e.description}</p>}
              <p className={e.source === 'community' ? 'text-lamp' : 'text-dim'}>
                {SOURCE[e.source]}
                {e.provider && ` (${e.provider})`}.
              </p>
              {e.artist && (
                <Link className="link" to={`/artists/${e.artist.slug}`}>
                  More from {e.artist.name}
                </Link>
              )}
            </div>
            <div className="space-y-3">
              {e.status !== 'cancelled' && (
                <Button
                  kind="main"
                  className="w-full"
                  busy={add.isPending}
                  onClick={() => (user ? add.mutate(e) : go(`/login?next=/events/${id}`))}
                >
                  Save to my wallet
                </Button>
              )}
              {e.ticketUrl && e.status === 'published' && e.date >= today() && (
                <a className="btn btn-side w-full" href={e.ticketUrl} rel="noopener noreferrer" target="_blank">
                  <Ticket size={18} aria-hidden />
                  Official tickets
                </a>
              )}
              <Button
                className="w-full"
                onClick={async () => {
                  if ((await shareLink(e.title, `${ORIGIN}/events/${id}`)) === 'copied') toast('Link copied.');
                }}
              >
                <Share2 size={18} aria-hidden />
                Share
              </Button>
              <p className="pt-2 text-dim">
                {e.savedBy === 1 ? '1 person has' : `${e.savedBy} people have`} saved this concert.
              </p>
              {fans.data?.enabled && fans.data.fans.length > 0 && (
                <div className="pt-3">
                  <h3 className="mb-2">Open to meeting</h3>
                  {fans.data.fans.map((p: any) => (
                    <Link key={p.uid} to={`/app/u/${p.handle}`} className="flex items-center gap-3 py-2">
                      <Avatar p={p} size={36} />
                      {p.displayName}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </Load>
  );
}

export function Artists() {
  const [q, set] = useState('');
  const r = useGet(`/public/artists?q=${encodeURIComponent(q)}`);
  return (
    <>
      <Head
        title="Artists"
        intro="Everyone here has been verified by a person on our team."
        help="artist-verification"
      />
      <input
        aria-label="Search artists"
        placeholder="Search artists"
        className="field mb-8 max-w-md"
        value={q}
        onChange={(e) => set(e.target.value)}
      />
      <Load q={r}>
        {(l) =>
          l.length ? (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {l.map((a: any) => (
                <Link
                  key={a.id}
                  to={`/artists/${a.slug}`}
                  className="relative isolate flex aspect-[4/3] flex-col justify-end overflow-hidden rounded-[18px] bg-[#070b1a] p-5 text-white"
                >
                  {a.photoId ? (
                    <>
                      <Photo id={a.photoId} alt="" className="absolute inset-0 -z-10 size-full object-cover" />
                      <span className="absolute inset-0 -z-10 bg-gradient-to-t from-black/80 to-transparent" />
                    </>
                  ) : (
                    <StageArt seed={a.id} />
                  )}
                  <span className="show flex items-center gap-2 text-2xl">
                    {a.name}
                    <BadgeCheck size={20} aria-label="Verified" />
                  </span>
                  <span className="text-white/80">{a.genres.join(', ')}</span>
                </Link>
              ))}
            </div>
          ) : (
            <Empty
              title={q ? `No artist matches "${q}"` : 'No verified artists yet'}
              action={
                <Link className="btn btn-side" to="/studio/apply">
                  Apply as an artist
                </Link>
              }
            >
              Artists appear here after we confirm who they are.
            </Empty>
          )
        }
      </Load>
    </>
  );
}
export function ArtistPage() {
  const { slug } = useParams();
  const q = useGet(`/public/artists/${slug}`);
  const { user } = useAuth();
  const go = useNavigate();
  const refresh = useRefresh();
  const f = useAction((id: string) => post(`/follow/${id}`), {
    then: () => refresh('/public/artists', '/following', '/feed'),
  });
  return (
    <Load q={q}>
      {(a) => (
        <>
          <div className="relative isolate mb-10 overflow-hidden rounded-[28px] bg-[#070b1a] px-6 pb-10 pt-40 text-white sm:px-10">
            {a.photoId ? (
              <>
                <Photo id={a.photoId} alt="" className="absolute inset-0 -z-10 size-full object-cover" />
                <span className="absolute inset-0 -z-10 bg-gradient-to-t from-black/85 to-black/10" />
              </>
            ) : (
              <StageArt seed={a.id} wide />
            )}
            <h1 className="flex flex-wrap items-center gap-3">
              {a.name}
              <BadgeCheck size={30} aria-label="Verified artist" />
            </h1>
            <p className="mt-2 text-white/85">{a.genres.join(', ')}</p>
            <div className="mt-5 flex items-center gap-4">
              <button
                className="btn bg-white text-[#060914]"
                disabled={f.isPending}
                aria-pressed={a.following}
                onClick={() => (user ? f.mutate(a.id) : go(`/login?next=/artists/${slug}`))}
              >
                {a.following ? 'Following' : 'Follow'}
              </button>
              <span>
                {a.followers} {a.followers === 1 ? 'follower' : 'followers'}
              </span>
            </div>
          </div>
          <div className="grid gap-12 md:grid-cols-[1fr_20rem]">
            <div className="space-y-12">
              <section>
                <h2 className="mb-3">About</h2>
                <p className="max-w-[65ch] whitespace-pre-line">{a.bio}</p>
              </section>
              <section>
                <h2 className="mb-3">Dates</h2>
                {a.events.length ? (
                  <ul className="border-b border-line">
                    {a.events.map((e: any) => (
                      <EventRow key={e.id} e={e} />
                    ))}
                  </ul>
                ) : (
                  <p className="text-dim">No dates announced.</p>
                )}
              </section>
              {a.galleryIds.length > 0 && (
                <section>
                  <h2 className="mb-3">Gallery</h2>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {a.galleryIds.map((i: string) => (
                      <Photo
                        key={i}
                        id={i}
                        alt={`Photo from ${a.name}`}
                        className="aspect-square w-full rounded-xl object-cover"
                      />
                    ))}
                  </div>
                </section>
              )}
            </div>
            <aside className="space-y-10">
              {a.posts.length > 0 && (
                <section>
                  <h2 className="mb-3">Latest</h2>
                  {a.posts.map((p: any) => (
                    <div key={p.id} className="mb-5">
                      <p className="whitespace-pre-line">{p.body}</p>
                      <p className="text-dim">{fmtDate(p.at)}</p>
                    </div>
                  ))}
                </section>
              )}
              {a.editions.length > 0 && (
                <section>
                  <h2 className="mb-3">Autograph editions</h2>
                  {a.editions.map((e: any) => (
                    <div key={e.id} className="mb-3">
                      <p className="font-semibold">{e.name}</p>
                      <p className="text-dim">
                        {e.eventTitle}. {e.issued} of {e.limit} issued{e.closed && ', closed'}.
                      </p>
                    </div>
                  ))}
                </section>
              )}
              {a.discography.length > 0 && (
                <section>
                  <h2 className="mb-3">Discography</h2>
                  <ul>
                    {a.discography.map((d: any, i: number) => (
                      <li key={i} className="py-1">
                        {d.link ? (
                          <a className="link" href={d.link} rel="noopener noreferrer">
                            {d.title}
                          </a>
                        ) : (
                          d.title
                        )}{' '}
                        <span className="text-dim">{d.year}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {a.links.length > 0 && (
                <section>
                  <h2 className="mb-3">Links</h2>
                  {a.links.map((l: string) => (
                    <a key={l} className="link block truncate py-1" href={l} rel="noopener noreferrer">
                      {l.replace(/^https:\/\/(www\.)?/, '')}
                    </a>
                  ))}
                </section>
              )}
            </aside>
          </div>
        </>
      )}
    </Load>
  );
}

const TYPES: Record<string, string> = {
  blog: 'Blog',
  editorial: 'Editorial',
  concert_story: 'Concert stories',
  announcement: 'Announcements',
};
export function Stories() {
  const [t, set] = useState('');
  const q = useGet(`/public/content?types=${t || Object.keys(TYPES).join(',')}`);
  return (
    <>
      <Head title="Stories" />
      <div className="mb-8">
        <Tabs label="Kind" value={t} on={set} items={[['', 'Everything'], ...Object.entries(TYPES)]} />
      </div>
      <Load q={q}>
        {(l) =>
          l.length ? (
            <ul className="border-b border-line">
              {l.map((c: any) => (
                <li key={c.id} className="border-t border-line">
                  <Link to={`/stories/${c.slug}`} className="block py-6 hover:bg-raise sm:px-3">
                    <h2>{c.title}</h2>
                    <p className="mt-1 max-w-[65ch] text-dim">{c.summary}</p>
                    <p className="mt-2 text-dim">{fmtDate(c.publishedAt)}</p>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title="No stories published yet">The first ones are being written.</Empty>
          )
        }
      </Load>
    </>
  );
}
export function Story() {
  const { slug } = useParams();
  const q = useGet(`/public/content/${slug}`);
  useEffect(() => {
    if (q.data) document.title = `${q.data.seoTitle || q.data.title} | Same Set`;
  }, [q.data]);
  return (
    <Load q={q}>
      {(c) => (
        <article className="mx-auto max-w-[68ch]">
          <h1>{c.title}</h1>
          <p className="mb-8 mt-3 text-dim">{fmtDate(c.publishedAt)}</p>
          {c.socialImageId && <Photo id={c.socialImageId} alt="" className="mb-8 w-full rounded-2xl" />}
          <Markdown text={c.body} />
        </article>
      )}
    </Load>
  );
}

const RESULT = {
  valid: [ShieldCheck, 'This autograph is genuine', 'text-good'],
  revoked: [ShieldAlert, 'This autograph was revoked', 'text-lamp'],
  tampered: [ShieldX, 'This record has been altered. Do not trust it.', 'text-bad'],
} as const;
export function Verify() {
  const [v, set] = useState('');
  const go = useNavigate();
  const id = v.trim().split('/').pop() ?? '';
  const [scan, setScan] = useState(false);
  return (
    <div className="mx-auto max-w-xl">
      <Head
        title="Verify an autograph"
        intro="Scan the QR code on a card, or enter its ID. You do not need an account."
        help="verifying-autographs"
      />
      <Form on={() => id && go(`/verify/${encodeURIComponent(id)}`)}>
        <Text label="Autograph ID or link" value={v} on={set} required />
        <div className="flex flex-wrap gap-3">
          <Button type="submit" kind="main">
            Check it
          </Button>
          <Button onClick={() => setScan(true)}>Scan a QR code</Button>
        </div>
      </Form>
      {scan && <Scanner close={() => setScan(false)} />}
    </div>
  );
}
export function VerifyResult() {
  useTitle('Verification');
  const { id } = useParams();
  const q = useGet(`/verify/${id}`);
  return (
    <div className="mx-auto max-w-2xl">
      <Load q={q}>
        {(a) => {
          const [I, title, tone] = RESULT[a.result as keyof typeof RESULT];
          return (
            <>
              <div className={`mb-8 flex items-center gap-4 ${tone}`}>
                <I size={52} className="shrink-0" aria-hidden />
                <h1>{title}</h1>
              </div>
              {a.signature && (
                <>
                  <div className="relative isolate mb-8 overflow-hidden rounded-[24px] bg-[#070b1a] p-8 text-white">
                    <StageArt seed={a.id} wide />
                    <Ink signature={a.signature} label={`Signature of ${a.artistName}`} />
                    <Symbol mono size={34} className="absolute bottom-5 right-5 opacity-90" />
                  </div>
                  <Panel>
                    <dl className="grid gap-5 sm:grid-cols-2">
                      <div>
                        <dt className="text-dim">Artist</dt>
                        <dd className="font-semibold">
                          {a.artistSlug ? (
                            <Link className="link" to={`/artists/${a.artistSlug}`}>
                              {a.artistName}
                            </Link>
                          ) : (
                            a.artistName
                          )}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-dim">Concert</dt>
                        <dd className="font-semibold">
                          {a.eventTitle}, {fmtDate(a.eventDate)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-dim">Edition</dt>
                        <dd className="font-semibold">
                          {a.editionName}, number {a.editionNumber} of {a.editionLimit}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-dim">Signed</dt>
                        <dd className="font-semibold">
                          {fmtTime(a.issuedAt)}, {a.method === 'station' ? 'at the signing table' : 'remotely'}
                        </dd>
                      </div>
                      <div className="sm:col-span-2">
                        <AuthLabel a={a.authenticity as Authenticity} />
                      </div>
                      <div className="sm:col-span-2">
                        <dt className="text-dim">Held by</dt>
                        <dd className="font-semibold">
                          {a.holder ? (
                            <Link className="link" to={`/app/u/${a.holder}`}>
                              @{a.holder}
                            </Link>
                          ) : (
                            'A member who keeps their collection private'
                          )}
                        </dd>
                      </div>
                    </dl>
                  </Panel>
                </>
              )}
              <Panel title="History" className="mt-6">
                <ol className="space-y-3">
                  {a.history.map((h: any, i: number) => (
                    <li key={i}>
                      <span className="font-semibold">{words(h.action)}</span>{' '}
                      <span className="text-dim">{fmtTime(h.at)}</span>
                      {h.note && <p>{h.note}</p>}
                    </li>
                  ))}
                </ol>
              </Panel>
              <details className="panel mt-6 p-5">
                <summary className="font-semibold">Technical proof</summary>
                <dl className="mt-4 space-y-3 [&_dd]:break-all">
                  <div>
                    <dt className="text-dim">SHA-256 of the sealed record</dt>
                    <dd>
                      <code>{a.hash}</code>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-dim">Ed25519 seal</dt>
                    <dd>
                      <code>{a.seal}</code>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-dim">Key</dt>
                    <dd>
                      <code>{a.keyId}</code>
                    </dd>
                  </div>
                </dl>
                <p className="mt-4 text-dim">
                  This is a digital signature held by Same Set, not a blockchain record. Public keys are at
                  /api/verify-keys.
                </p>
              </details>
            </>
          );
        }}
      </Load>
    </div>
  );
}
export const useTitle = (t: string) =>
  useEffect(() => {
    document.title = `${t} | Same Set`;
  }, [t]);

/** Opens Same Set links only, and only inside the app, whatever a code contains. */
export function Scanner({ close }: { close: () => void }) {
  const vid = useRef<HTMLVideoElement>(null);
  const [err, set] = useState('');
  const go = useNavigate();
  const done = useRef(close);
  done.current = close;
  useEffect(() => {
    let stop = false,
      stream: MediaStream | undefined;
    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      } catch {
        set(
          "The camera is not available. Allow camera access, or open your phone's camera app and point it at the code.",
        );
        return;
      }
      if (stop) return stream.getTracks().forEach((t) => t.stop());
      const v = vid.current!;
      v.srcObject = stream;
      await v.play();
      const { default: jsQR } = await import('jsqr');
      const c = document.createElement('canvas'),
        g = c.getContext('2d', { willReadFrequently: true })!;
      const loop = () => {
        if (stop) return;
        if (v.videoWidth) {
          c.width = 480;
          c.height = Math.round((480 * v.videoHeight) / v.videoWidth);
          g.drawImage(v, 0, 0, c.width, c.height);
          const r = jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
          if (r) {
            const path = localPath(r.data);
            if (path) {
              done.current();
              go(path);
              return;
            }
            set('That is not a Same Set code.');
          }
        }
        setTimeout(loop, 150);
      };
      loop();
    })();
    return () => {
      stop = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [go]);
  return (
    <Modal title="Scan a code" close={close}>
      <video ref={vid} muted playsInline className="aspect-square w-full rounded-2xl bg-black object-cover" />
      <p role="status" className="mt-4 text-dim">
        {err || 'Point the camera at the code on the signing table or on a card.'}
      </p>
    </Modal>
  );
}
export function localPath(t: string): string | null {
  try {
    const u = new URL(t);
    if (u.origin !== new URL(ORIGIN).origin) return null;
    return /^\/(sign|verify|cards|events)\/[\w-]+$/.test(u.pathname) ? u.pathname + u.search : null;
  } catch {
    return null;
  }
}
export function PublicCard() {
  const { id } = useParams();
  const q = useGet(`/cards/${id}`);
  return (
    <Load q={q}>
      {(c) => (
        <div className="grid gap-10 md:grid-cols-[20rem_1fr]">
          <Pass card={c} live />
          <div className="space-y-5">
            <h1>{c.concertName}</h1>
            <p className="text-dim">
              {[c.artistName, c.venue, c.city].filter(Boolean).join(', ')}, {fmtDate(c.date)}
            </p>
            {c.owner && (
              <p>
                From the wallet of{' '}
                <Link className="link" to={`/app/u/${c.owner}`}>
                  @{c.owner}
                </Link>
              </p>
            )}
            {c.memory.favouriteMoment && <p className="max-w-[60ch] text-lg">{c.memory.favouriteMoment}</p>}
            {c.memory.favouriteSong && (
              <p>
                <span className="text-dim">Song of the night:</span> {c.memory.favouriteSong}
              </p>
            )}
            {c.autographs.map((a: any) => (
              <Link key={a.id} className="btn btn-side" to={`/verify/${a.id}`}>
                <ShieldCheck size={18} aria-hidden />
                Verify the autograph
              </Link>
            ))}
          </div>
        </div>
      )}
    </Load>
  );
}
export function NotFound() {
  useTitle('Not found');
  return (
    <Empty
      title="This page is not on the setlist"
      action={
        <Link className="btn btn-main" to="/">
          Back to the start
        </Link>
      }
    >
      Check the address, or head back.
    </Empty>
  );
}

// ---- help: the same files as docs/guides, so the app and the documentation cannot disagree ----
const FILES = import.meta.glob('../../../../docs/guides/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;
const GUIDES = Object.entries(FILES).map(([p, t]) => ({
  slug: p.split('/').pop()!.replace('.md', ''),
  title: /^# (.+)/m.exec(t)?.[1] ?? '',
  group: /^Audience: (.+)$/m.exec(t)?.[1] ?? 'Everyone',
  text: t
    .replace(/^# .+\n/, '')
    .replace(/^Audience: .+\n/m, '')
    .replace(/\]\(([\w-]+)\.md\)/g, '](/help/$1)')
    .replace(/^!\[.*$(\n\*.*\*$)?/gm, ''),
}));
export function Help() {
  useTitle('Help');
  const [q, set] = useState('');
  const cms = useGet('/public/content?types=help,faq');
  const hit = GUIDES.filter((g) => `${g.title} ${g.text}`.toLowerCase().includes(q.toLowerCase()));
  const groups = [...new Set(GUIDES.map((g) => g.group))].sort(
    (a, b) => ['Everyone', 'Fans', 'Artists', 'Staff'].indexOf(a) - ['Everyone', 'Fans', 'Artists', 'Staff'].indexOf(b),
  );
  return (
    <>
      <Head title="Help" intro="Guides for fans, artists and the team.">
        <Link to="/app/support" className="btn btn-side">
          Contact support
        </Link>
      </Head>
      <input
        aria-label="Search help"
        placeholder="Search help"
        className="field mb-10 max-w-md"
        value={q}
        onChange={(e) => set(e.target.value)}
      />
      <div className="grid gap-10 md:grid-cols-2">
        {groups.map((g) => {
          const l = hit.filter((x) => x.group === g);
          return l.length ? (
            <section key={g}>
              <h2 className="mb-3">{g === 'Staff' ? 'Same Set team' : g}</h2>
              <ul>
                {l.map((x) => (
                  <li key={x.slug}>
                    <Link className="link inline-block py-1.5" to={`/help/${x.slug}`}>
                      {x.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null;
        })}
        {!!cms.data?.length && (
          <section>
            <h2 className="mb-3">Questions</h2>
            {cms.data.map((c: any) => (
              <details key={c.id} className="border-t border-line py-3">
                <summary className="font-semibold">{c.title}</summary>
                <div className="mt-3">
                  <Markdown text={c.body} />
                </div>
              </details>
            ))}
          </section>
        )}
      </div>
      {!hit.length && <Empty title={`Nothing about "${q}"`}>Try another word, or contact support.</Empty>}
    </>
  );
}
export function Guide() {
  const { slug } = useParams();
  const g = GUIDES.find((x) => x.slug === slug);
  return g ? (
    <article>
      <Link to="/help" className="link">
        All help
      </Link>
      <h1 className="mb-8 mt-4">{g.title}</h1>
      <Markdown text={g.text} />
    </article>
  ) : (
    <NotFound />
  );
}
