import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate, useOutletContext, useSearchParams } from 'react-router';
import {
  HISTORY_SOURCES,
  MUSIC_PROVIDERS,
  readHistoryFile,
  STAGE_LABEL,
  type Listening,
  type MusicPrefs,
  type MusicProvider,
} from '@same-set/core';
import { del, fmtDate, fmtTime, post, put, SHELL, useGet, useRefresh, type Me } from '../lib';
import { Button, Check, Empty, Field, Form, Head, Load, Modal, Panel, Select, Stat, TagInput, useAction } from '../ui';
import { Columns, InPhase, Ranks } from '../charts';

export function MusicShell() {
  return (
    <>
      <nav aria-label="My Music" className="mb-8 flex flex-wrap gap-x-6 border-b border-line pb-3">
        {[
          ['/app/music', 'Connected music'],
          ['/app/music/analytics', 'Listening'],
          ['/app/music/privacy', 'Match and privacy'],
        ].map(([to, l]) => (
          <NavLink
            key={to}
            to={to!}
            end
            className={({ isActive }) =>
              `py-2 font-medium ${isActive ? 'underline decoration-2 underline-offset-8' : 'text-dim hover:text-ink'}`
            }
          >
            {l}
          </NavLink>
        ))}
      </nav>
      <Outlet context={useOutletContext<Me>()} />
    </>
  );
}

type Stage = { ok: boolean; count: number; at: string | null; error: string | null };
interface Connection {
  status: string;
  account: string;
  connectedAt: string;
  lastSyncAt: string | null;
  error: string | null;
  stages: Record<string, Stage>;
}
interface Music {
  providers: {
    id: MusicProvider;
    available: boolean;
    connection: Connection | null;
    items: Record<string, { at: string; count: number; top: any[] }>;
  }[];
  files: Record<string, { plays: number; from: string; to: string; at: string }>;
  shazam: { at: string; count: number; items: any[] } | null;
  prefs: MusicPrefs;
}

// ---- the sync screen ----
type Run = { state: 'wait' | 'ok' | 'bad'; count?: number; error?: string };
/** Asks the server for one step at a time. The ring moves only when the service has answered that step. */
function Sync({ id, close }: { id: MusicProvider; close: () => void }) {
  const p = MUSIC_PROVIDERS[id];
  const [runs, set] = useState<Record<string, Run>>({});
  const [end, setEnd] = useState<'' | 'done' | 'expired'>('');
  const [round, again] = useState(0);
  const r = useRefresh();
  useEffect(() => {
    let live = true;
    set({});
    setEnd('');
    void (async () => {
      for (const s of p.stages) {
        if (!live) return;
        const x = await post(`/music/${id}/sync/${s}`).catch((e: Error) => ({
          ok: false,
          error: e.message,
          expired: false,
        }));
        if (!live) return;
        set((c) => ({ ...c, [s]: x.ok ? { state: 'ok', count: x.count } : { state: 'bad', error: x.error } }));
        if (x.expired) return setEnd('expired');
      }
      setEnd('done');
      void r('/music', '/matches');
    })();
    return () => {
      live = false;
    };
  }, [id, round]);
  const l = Object.values(runs),
    good = l.filter((x) => x.state === 'ok').length,
    now = p.stages.find((s) => !runs[s]);
  const title =
    end === 'expired'
      ? `${p.label} ended the connection`
      : end
        ? good === p.stages.length
          ? `${p.label} is in phase`
          : good
            ? 'Partly synced'
            : 'Nothing could be synced'
        : `Syncing ${p.label}`;
  return (
    <Modal title={title} close={close}>
      <InPhase
        done={l.length}
        total={p.stages.length}
        state={!end ? 'busy' : good === p.stages.length ? 'good' : good ? 'still' : 'bad'}
      />
      <p role="status" className="my-5 text-center">
        {end === 'expired'
          ? 'Connect again to carry on.'
          : end
            ? `${good} of ${p.stages.length} parts arrived. This is exactly what ${p.label} sent.`
            : `Asking for: ${STAGE_LABEL[now ?? '']?.toLowerCase() ?? ''}. ${l.length} of ${p.stages.length} answered.`}
      </p>
      <ul className="border-b border-line">
        {p.stages.map((s) => {
          const x = runs[s];
          return (
            <li key={s} className="flex flex-wrap justify-between gap-x-4 border-t border-line py-2.5">
              <span>{STAGE_LABEL[s]}</span>
              <span className={`tabular-nums ${x?.state === 'ok' ? 'text-good' : x ? 'text-bad' : 'text-dim'}`}>
                {x
                  ? x.state === 'ok'
                    ? `${x.count} received`
                    : 'Did not arrive'
                  : end
                    ? 'Not asked'
                    : s === now
                      ? 'Asking'
                      : 'Waiting'}
              </span>
              {x?.error && <span className="w-full text-dim">{x.error}</span>}
            </li>
          );
        })}
      </ul>
      {end && (
        <div className="mt-5">
          <h3>What {p.label} does not share</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-dim">
            {p.cannot.map((c) => (
              <li key={c}>{c}.</li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        {end === 'done' && good < p.stages.length && <Button onClick={() => again(round + 1)}>Try again</Button>}
        <Button kind={end ? 'main' : 'side'} onClick={close}>
          {end ? 'Done' : 'Stop'}
        </Button>
      </div>
    </Modal>
  );
}
declare global {
  interface Window {
    MusicKit?: {
      configure(x: object): Promise<unknown>;
      getInstance(): { authorize(): Promise<string>; unauthorize(): Promise<void> };
    };
  }
}
function loadMusicKit(): Promise<NonNullable<Window['MusicKit']>> {
  return new Promise((ok, no) => {
    if (window.MusicKit) return ok(window.MusicKit);
    const stop = () =>
      no(new Error('Apple Music could not be loaded. Check your connection, or any blocker, and try again.'));
    document.addEventListener('musickitloaded', () => ok(window.MusicKit!), { once: true });
    const s = document.createElement('script');
    s.src = 'https://js-cdn.music.apple.com/musickit/v3/musickit.js';
    s.onerror = stop;
    document.head.append(s);
    setTimeout(stop, 20_000);
  });
}
/** Says what will be read and what will not, before the service's own sign-in opens. */
function Connect({ id, close, synced }: { id: MusicProvider; close: () => void; synced: () => void }) {
  const p = MUSIC_PROVIDERS[id];
  const [hand, setHand] = useState(false);
  const r = useRefresh();
  const go = useAction(async () => {
    setHand(true);
    if (id === 'spotify') {
      location.assign((await post('/music/spotify/start')).url);
      return new Promise(() => undefined); // this page is leaving
    }
    const { developerToken } = await post('/music/apple/start');
    const kit = await loadMusicKit();
    await kit.configure({ developerToken, app: { name: 'Same Set', build: '1' } });
    const userToken = await kit
      .getInstance()
      .authorize()
      .catch(() => {
        throw new Error('You closed the Apple Music sign-in. Nothing was connected.');
      });
    await post('/music/apple/finish', { userToken });
    await r('/music');
    synced();
  }, {});
  useEffect(() => {
    if (go.isError) setHand(false);
  }, [go.isError]);
  return (
    <Modal title={`Connect ${p.label}`} close={close}>
      <InPhase state={hand ? 'busy' : 'still'} />
      {hand ? (
        <p role="status" className="my-5 text-center">
          Opening {p.label}. Sign in there, not here. We never see your password.
        </p>
      ) : (
        <>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <div>
              <h3>We will read</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {p.gives.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </div>
            <div>
              <h3>We cannot get</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-dim">
                {p.cannot.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </div>
          </div>
          <p className="mt-5 text-dim">
            We can only read. We cannot play, change or post anything. Disconnecting deletes what was read.
          </p>
        </>
      )}
      <div className="mt-6 flex justify-end gap-3">
        <Button onClick={close}>Cancel</Button>
        <Button kind="main" busy={go.isPending} onClick={() => go.mutate()}>
          Continue to {p.label}
        </Button>
      </div>
    </Modal>
  );
}
/** Where Spotify sends people back. */
export function SpotifyReturn() {
  const [q] = useSearchParams();
  const go = useNavigate();
  const [bad, set] = useState('');
  const once = useRef(false);
  useEffect(() => {
    if (once.current) return;
    once.current = true;
    const code = q.get('code'),
      state = q.get('state');
    if (!code || !state)
      return set(
        q.get('error') === 'access_denied'
          ? 'You chose not to connect. Nothing was shared.'
          : 'Spotify did not finish the connection.',
      );
    post('/music/spotify/finish', { code, state }).then(
      () => go('/app/music?sync=spotify', { replace: true }),
      (e: Error) => set(e.message),
    );
  }, []);
  return bad ? (
    <Empty
      title="Spotify is not connected"
      action={
        <Link className="btn btn-main" to="/app/music">
          Back to My Music
        </Link>
      }
    >
      {bad}
    </Empty>
  ) : (
    <div className="py-10 text-center">
      <InPhase />
      <p role="status" className="mt-6">
        Checking with Spotify
      </p>
    </div>
  );
}

// ---- connected music ----
const TOP: Record<MusicProvider, string[]> = {
  spotify: ['topArtists', 'topTracks', 'recent'],
  apple: ['recent', 'heavy', 'artists'],
};
export function ConnectedMusic() {
  const q = useGet<Music>('/music');
  const [sp, setSp] = useSearchParams();
  const [open, set] = useState<MusicProvider | null>(null),
    [sync, setSync] = useState<MusicProvider | null>(sp.get('sync') === 'spotify' ? 'spotify' : null);
  const r = useRefresh();
  const cut = useAction((id: string) => del(`/music/${id}`), {
    done: 'Disconnected. What it gave us was deleted.',
    then: () => r('/music', '/matches'),
  });
  return (
    <>
      <Head
        title="My Music"
        intro="Connect the services you use. You choose what is read, who sees it and when it stops."
        help="connecting-spotify"
      />
      <Load q={q}>
        {(d) => (
          <div className="space-y-6">
            {d.providers.map((p) => {
              const info = MUSIC_PROVIDERS[p.id],
                c = p.connection,
                ended = c?.status === 'expired';
              const missed = c ? Object.values(c.stages).filter((s) => !s.ok).length : 0;
              return (
                <Panel
                  key={p.id}
                  title={info.label}
                  action={
                    c && (
                      <span className={`font-semibold ${ended ? 'text-bad' : 'text-good'}`}>
                        {ended ? 'Needs connecting again' : 'Connected'}
                      </span>
                    )
                  }
                >
                  {!c ? (
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <p className="max-w-[52ch] text-dim">
                        {p.available
                          ? `Reads ${info.gives.slice(0, 3).join(', ').toLowerCase()}. ${info.derive ? 'Can be used in Match if you allow it.' : 'Shown only to you, as Spotify requires.'}`
                          : `${info.label} is not switched on yet. The Same Set team must add its approved keys first. You can still import a file below.`}
                      </p>
                      {p.available && SHELL ? (
                        <p className="text-dim">Connect on the Same Set website. It will then show here too.</p>
                      ) : (
                        <Button kind="main" disabled={!p.available} onClick={() => set(p.id)}>
                          Connect
                        </Button>
                      )}
                    </div>
                  ) : (
                    <>
                      <dl className="grid gap-4 sm:grid-cols-3">
                        {[
                          ['Account', c.account],
                          ['Last synced', c.lastSyncAt ? fmtTime(c.lastSyncAt) : 'Not yet'],
                          ['Connected', fmtDate(c.connectedAt)],
                        ].map(([k, v]) => (
                          <div key={k}>
                            <dt className="text-dim">{k}</dt>
                            <dd className="font-semibold">{v}</dd>
                          </div>
                        ))}
                      </dl>
                      {(c.error || missed > 0) && (
                        <p className="mt-4 text-bad">{c.error ?? `${missed} parts did not arrive last time.`}</p>
                      )}
                      <div className="mt-5 flex flex-wrap gap-3">
                        {ended ? (
                          <Button kind="main" onClick={() => set(p.id)}>
                            Connect again
                          </Button>
                        ) : (
                          <Button kind="main" onClick={() => setSync(p.id)}>
                            Sync now
                          </Button>
                        )}
                        <Button kind="bad" busy={cut.isPending} onClick={() => cut.mutate(p.id)}>
                          Disconnect and delete
                        </Button>
                      </div>
                      <div className="mt-7 grid gap-7 md:grid-cols-3">
                        {TOP[p.id].map(
                          (s) =>
                            p.items[s] && (
                              <section key={s}>
                                <h3>{STAGE_LABEL[s]}</h3>
                                <ol className="mt-2 space-y-1.5">
                                  {p.items[s]!.top.slice(0, 6).map((i, n) => (
                                    <li key={n}>
                                      {i.url ? (
                                        <a className="link" href={i.url} target="_blank" rel="noopener noreferrer">
                                          {i.name}
                                        </a>
                                      ) : (
                                        i.name
                                      )}
                                      {i.artist && <span className="text-dim"> {i.artist}</span>}
                                    </li>
                                  ))}
                                </ol>
                                <p className="mt-2 text-[0.95rem] text-dim">
                                  {p.items[s]!.count} from {info.label}, {fmtDate(p.items[s]!.at)}
                                </p>
                              </section>
                            ),
                        )}
                      </div>
                    </>
                  )}
                </Panel>
              );
            })}
            <Files d={d} />
            <Panel title="Shazam">
              <p className="max-w-[60ch]">
                Apple gives apps a way to recognise songs, but no way to read your Shazam list. Download your library
                from shazam.com and add the file above. Songs you identified are kept as discoveries and never counted
                as listening.
              </p>
              {d.shazam && (
                <ul className="mt-4 columns-1 gap-8 sm:columns-2">
                  {d.shazam.items.slice(0, 12).map((i, n) => (
                    <li key={n} className="break-inside-avoid py-1">
                      {i.name} <span className="text-dim">{i.artist}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        )}
      </Load>
      {open && (
        <Connect
          id={open}
          close={() => set(null)}
          synced={() => {
            set(null);
            setSync(open);
          }}
        />
      )}
      {sync && (
        <Sync
          id={sync}
          close={() => {
            setSync(null);
            setSp({}, { replace: true });
            void r('/music');
          }}
        />
      )}
    </>
  );
}
function Files({ d }: { d: Music }) {
  const r = useRefresh();
  const [at, set] = useState<{ done: number; total: number } | null>(null);
  const add = useAction(
    async (l: File[]) => {
      let added = 0,
        repeated = 0,
        skipped = 0;
      const read = [];
      for (const f of l) {
        if (f.size > 60e6)
          throw new Error(`${f.name} is too large. Choose the separate history files, not the whole archive.`);
        read.push(readHistoryFile(f.name, await f.text()));
      }
      const total = read.reduce((n, x) => n + x.plays.length, 0);
      let done = 0;
      set({ done, total });
      for (const x of read) {
        skipped += x.skipped;
        for (let i = 0; i < x.plays.length; i += 4000) {
          const part = x.plays.slice(i, i + 4000);
          const a = await post('/music/import', { source: x.source, plays: part });
          added += a.added;
          repeated += a.repeated;
          done += part.length;
          set({ done, total });
        }
      }
      await post('/music/import/done');
      return `${added.toLocaleString()} added. ${repeated.toLocaleString()} were already here. ${skipped.toLocaleString()} had no song or date and were left out.`;
    },
    { done: (m) => m, then: () => r('/music', '/matches') },
  );
  useEffect(() => {
    if (!add.isPending) set(null);
  }, [add.isPending]);
  const cut = useAction((k: string) => del(`/music/${k}`), { done: 'Deleted.', then: () => r('/music', '/matches') });
  const have: [string, string][] = [
    ...Object.entries(d.files).map(([k, f]): [string, string] => [
      k,
      `${f.plays.toLocaleString()} plays, ${f.from} to ${f.to}`,
    ]),
    ...(d.shazam ? [['shazam_file', `${d.shazam.count.toLocaleString()} songs identified`] as [string, string]] : []),
  ];
  return (
    <Panel
      title="Your listening history files"
      action={
        <Link className="link" to="/help/listening-analytics">
          How to get them
        </Link>
      }
    >
      <p className="max-w-[62ch]">
        No service lets an app read your listening time. Your own download from Spotify or Apple does contain it. The
        file is read here in your browser. Only the song, artist, time and length are sent.
      </p>
      {have.length > 0 && (
        <ul className="mt-4 border-b border-line">
          {have.map(([k, t]) => (
            <li key={k} className="flex flex-wrap items-center justify-between gap-3 border-t border-line py-3">
              <span>
                <span className="font-semibold">{HISTORY_SOURCES[k as keyof typeof HISTORY_SOURCES]}</span>
                <span className="block text-dim">{t}</span>
              </span>
              <Button kind="bad" busy={cut.isPending} onClick={() => cut.mutate(k)}>
                Delete
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-5">
        <Field label="Add files" help="Spotify .json, or Apple Music and Shazam .csv. You can choose several.">
          {(id) => (
            <input
              id={id}
              type="file"
              multiple
              accept=".json,.csv"
              className="field"
              disabled={add.isPending}
              onChange={(e) => {
                const l = [...(e.target.files ?? [])];
                e.target.value = '';
                if (l.length) add.mutate(l);
              }}
            />
          )}
        </Field>
        {at && (
          <p role="status" className="mt-3 tabular-nums">
            {at.done.toLocaleString()} of {at.total.toLocaleString()} plays saved
          </p>
        )}
      </div>
    </Panel>
  );
}

// ---- listening ----
type Answer = Listening & {
  available: { first: string; last: string; plays: number } | null;
  library: { songs: number; at: string; genres: { name: string; songs: number }[] } | null;
};
const back = (d: string, n: number) => new Date(Date.parse(d) - n * 864e5).toISOString().slice(0, 10);
const hrs = (x: { hours: number | null; plays: number }) =>
  `${x.plays.toLocaleString()} plays${x.hours === null ? '' : `, ${x.hours} h`}`;
export function Analytics() {
  const [span, setSpan] = useState('30'),
    [by, setBy] = useState<'day' | 'week' | 'month'>('day'),
    [source, setSource] = useState('all'),
    [own, setOwn] = useState({ from: '', to: '' });
  const offset = -new Date().getTimezoneOffset();
  const base = useGet<Answer>(`/music/analytics?offset=${offset}`);
  const a = base.data?.available;
  const range =
    span === 'own'
      ? own
      : a
        ? {
            from:
              span === 'all'
                ? back(a.last, 3650) > a.first
                  ? back(a.last, 3650)
                  : a.first
                : back(a.last, Number(span) - 1),
            to: a.last,
          }
        : null;
  const q = useGet<Answer>(
    range?.from && range.to
      ? `/music/analytics?from=${range.from}&to=${range.to}&by=${by}&source=${source}&offset=${offset}`
      : null,
  );
  return (
    <>
      <Head
        title="Your listening"
        intro="Counted by Same Set from the history files you added. Nothing here is estimated."
        help="listening-analytics"
      />
      <Load q={base}>
        {(b) =>
          !b.available ? (
            <Empty
              title="No listening history yet"
              action={
                <Link className="btn btn-main" to="/app/music">
                  Add a history file
                </Link>
              }
            >
              Spotify and Apple Music do not give apps your listening time, so we will not guess it. Add the file you
              can download from them and it is worked out from that.
            </Empty>
          ) : (
            <>
              <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Select
                  label="Period"
                  value={span}
                  on={(x) => {
                    setSpan(x);
                    setBy(x === '30' ? 'day' : x === '90' ? 'week' : x === 'own' ? by : 'month');
                    if (x === 'own') setOwn({ from: back(b.available!.last, 29), to: b.available!.last });
                  }}
                  options={[
                    ['30', 'Last 30 days'],
                    ['90', 'Last 90 days'],
                    ['365', 'Last year'],
                    ['all', 'Everything'],
                    ['own', 'Choose dates'],
                  ]}
                />
                <Select
                  label="Show by"
                  value={by}
                  on={(x) => setBy(x as 'day')}
                  options={[
                    ['day', 'Day'],
                    ['week', 'Week'],
                    ['month', 'Month'],
                  ]}
                />
                <Select
                  label="From"
                  value={source}
                  on={setSource}
                  options={[
                    ['all', 'All files'],
                    ['spotify_file', 'Spotify file'],
                    ['apple_file', 'Apple Music file'],
                  ]}
                />
                {span === 'own' &&
                  (['from', 'to'] as const).map((k) => (
                    <Field key={k} label={k === 'from' ? 'Start' : 'End'}>
                      {(id) => (
                        <input
                          id={id}
                          type="date"
                          className="field"
                          value={own[k]}
                          onChange={(e) => setOwn({ ...own, [k]: e.target.value })}
                        />
                      )}
                    </Field>
                  ))}
              </div>
              <Load q={q}>{(d) => <Report d={d} by={by} />}</Load>
            </>
          )
        }
      </Load>
      {base.data?.library && (
        <Panel title="Your Apple Music library" className="mt-8">
          <p className="mb-5 text-dim">
            {base.data.library.songs} saved songs, as Apple Music supplied them on {fmtDate(base.data.library.at)}.
            These are songs you keep, not songs you played.
          </p>
          <Ranks
            items={base.data.library.genres.map((g) => ({ name: g.name, n: g.songs, note: `${g.songs} songs` }))}
            value="Genres in your library"
          />
        </Panel>
      )}
    </>
  );
}
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
function Report({ d, by }: { d: Answer; by: string }) {
  if (!d.plays)
    return (
      <Empty title="Nothing in this period">
        Choose other dates. Your files cover {fmtDate(d.available!.first)} to {fmtDate(d.available!.last)}.
      </Empty>
    );
  const timed = d.hours !== null;
  const name = (k: string) =>
    by === 'month'
      ? fmtDate(`${k}-01`, { month: 'long', year: 'numeric' })
      : `${by === 'week' ? 'Week of ' : ''}${fmtDate(k, { day: 'numeric', month: 'short', year: 'numeric' })}`;
  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
        <Stat n={timed ? d.hours!.toLocaleString() : 'Unknown'} label="hours heard" />
        <Stat n={d.plays.toLocaleString()} label="plays of 30 seconds or more" />
        <Stat n={`${d.activeDays} of ${d.days}`} label="days with music" />
        <Stat n={d.longestStreak} label="days in a row, at most" />
      </div>
      <Panel>
        <Columns
          title={timed ? 'Listening time' : 'Plays'}
          unit={timed ? 'hours' : 'plays'}
          data={d.series.map((s) => ({ label: name(s.key), value: timed ? s.hours : s.plays }))}
          short={(_, i) =>
            by === 'month'
              ? fmtDate(`${d.series[i]!.key}-01`, { month: 'short' })
              : fmtDate(d.series[i]!.key, { day: 'numeric', month: 'short' })
          }
        />
      </Panel>
      <div className="grid items-start gap-8 md:grid-cols-2">
        <Panel title="Top artists">
          <Ranks items={d.artists.slice(0, 10).map((x) => ({ name: x.name, n: x.plays, note: hrs(x) }))} />
        </Panel>
        <Panel title="Top tracks">
          <Ranks
            items={d.tracks.slice(0, 10).map((x) => ({ name: x.name, sub: x.artist, n: x.plays, note: hrs(x) }))}
          />
        </Panel>
        <Panel>
          <Columns
            title="Time of day"
            unit="plays"
            data={d.byHour.map((value, h) => ({ label: `${String(h).padStart(2, '0')}:00`, value }))}
            short={(l) => l.slice(0, 2)}
          />
        </Panel>
        <Panel>
          <Columns
            title="Day of the week"
            unit="plays"
            data={d.byWeekday.map((value, i) => ({ label: DAYS[i]!, value }))}
            short={(l) => l.slice(0, 3)}
          />
        </Panel>
        <Panel title="New to your history">
          {d.discoveries.length ? (
            <ul className="space-y-1.5">
              {d.discoveries.slice(0, 10).map((x) => (
                <li key={x.name} className="flex justify-between gap-4">
                  <span>{x.name}</span>
                  <span className="text-dim">{fmtDate(x.first, { day: 'numeric', month: 'short' })}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-dim">No artist appeared for the first time.</p>
          )}
          <p className="mt-4 text-[0.95rem] text-dim">
            First seen in your files. You may have heard them elsewhere before.
          </p>
        </Panel>
        <Panel title="How your taste moved">
          <ol className="space-y-1.5">
            {d.evolution.slice(-12).map((x) => (
              <li key={x.month} className="flex justify-between gap-4">
                <span className="text-dim">{fmtDate(`${x.month}-01`, { month: 'short', year: 'numeric' })}</span>
                <span className="text-right">
                  {x.artist}, {x.plays} plays
                </span>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-[0.95rem] text-dim">Your most played artist each month.</p>
        </Panel>
        <Panel title="Genres">
          {d.genres.length ? (
            <>
              <Ranks items={d.genres.map((g) => ({ name: g.name, n: g.plays, note: `${g.plays} plays` }))} />
              <p className="mt-4 text-[0.95rem] text-dim">
                Known for {d.genreKnown.toLocaleString()} of {d.plays.toLocaleString()} plays.
              </p>
            </>
          ) : (
            <p className="text-dim">These files do not include genres, so none are shown.</p>
          )}
        </Panel>
        <Panel title="Milestones">
          {d.milestones.length ? (
            <ul className="list-disc space-y-1 pl-5">
              {d.milestones.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          ) : (
            <p className="text-dim">None in this period yet.</p>
          )}
        </Panel>
      </div>
      <p className="max-w-[70ch] text-dim">
        {timed
          ? `Time comes from ${d.timed.toLocaleString()} plays whose file records how long you listened. `
          : 'These files do not record how long you listened, so no time is shown. '}
        Skips under 30 seconds add to time, not to plays. Days and hours use this device’s time zone.
      </p>
    </div>
  );
}

// ---- match and privacy ----
const WHO = [
  ['private', 'Only me'],
  ['connections', 'My connections'],
  ['public', 'Anyone who can see my profile'],
] as const;
export function MusicPrivacy() {
  const q = useGet<Music>('/music');
  return (
    <>
      <Head
        title="Match and privacy"
        intro="Nothing below is on until you turn it on. Each choice can be undone at any time."
        help="music-privacy"
      />
      <Load q={q}>{(d) => <Prefs key={JSON.stringify(d.prefs)} start={d.prefs} />}</Load>
    </>
  );
}
function Prefs({ start }: { start: MusicPrefs }) {
  const me = useOutletContext<Me>();
  const [v, set] = useState(start);
  const r = useRefresh();
  const a = useAction(() => put('/music/prefs', v), { done: 'Saved.', then: () => r('/music', '/matches', '/people') });
  const m = (k: 'service' | 'history' | 'communities') => ({
    value: v.match[k],
    on: (x: boolean) => set({ ...v, match: { ...v.match, [k]: x } }),
  });
  return (
    <Form on={() => a.mutate()} className="max-w-2xl space-y-8">
      <Panel title="What Match may compare">
        {!me.settings.discoverable && (
          <p className="mb-5">
            Matching itself is off.{' '}
            <Link className="link" to="/app/settings">
              Turn it on in Settings
            </Link>{' '}
            for these choices to matter.
          </p>
        )}
        <div className="space-y-4">
          <Check
            label="Music from Apple Music"
            help="Library and recent artists, songs, albums and genres."
            {...m('service')}
          />
          <Check
            label="My history files"
            help="Your most played artists, songs and genres. Never times, dates or hours."
            {...m('history')}
          />
          <Check label="Communities I joined" {...m('communities')} />
          <p className="text-dim">
            Spotify account data is never compared with anyone. Spotify’s rules do not allow it.
          </p>
        </div>
      </Panel>
      <Panel title="Who can find you">
        <Select
          label="Only match me with"
          value={v.audience}
          on={(x) => set({ ...v, audience: x as MusicPrefs['audience'] })}
          options={[
            ['everyone', 'Anyone who shares something with me'],
            ['communities', 'People in a community I joined'],
            ['mutual', 'People my connections know'],
          ]}
        />
        <div className="mt-5">
          <TagInput
            label="Artists to keep out"
            help="They are left out of your listening page, your profile and Match."
            value={v.hiddenArtists}
            on={(hiddenArtists) => set({ ...v, hiddenArtists })}
            max={200}
          />
        </div>
      </Panel>
      <Panel title="On your profile">
        <div className="grid gap-5 sm:grid-cols-2">
          {(
            [
              ['hours', 'Hours heard'],
              ['artists', 'Top artists'],
              ['genres', 'Top genres'],
              ['discoveries', 'New artists'],
            ] as const
          ).map(([k, l]) => (
            <Select
              key={k}
              label={l}
              value={v.profile[k]}
              on={(x) => set({ ...v, profile: { ...v.profile, [k]: x as 'private' } })}
              options={WHO}
            />
          ))}
        </div>
        <p className="mt-4 text-dim">
          Covers the last 90 days in your files. Nobody sees single plays or times of day.
        </p>
      </Panel>
      <Button type="submit" kind="main" busy={a.isPending}>
        Save choices
      </Button>
    </Form>
  );
}
