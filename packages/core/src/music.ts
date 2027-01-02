import { z } from 'zod';

/**
 * What each music service really allows. `derive` is the important one: Spotify's Developer Policy (section III, item 13)
 * forbids analysing its content, building listenership metrics and profiling people, so data from its API may only be shown
 * back to the person it belongs to. It never reaches analytics or Match.
 */
export const MUSIC_PROVIDERS = {
  spotify: {
    label: 'Spotify',
    connect: 'oauth',
    derive: false,
    gives: ['Top artists', 'Top tracks', 'The last 50 plays', 'Saved songs', 'Playlist names'],
    cannot: [
      'Listening time or play counts. Spotify does not supply them',
      'Your full history. Only the last 50 plays are available',
      'Analytics or matching. Spotify’s rules forbid using its data for either, so it is only ever shown to you',
    ],
    stages: ['profile', 'topArtists', 'topTracks', 'recent', 'saved', 'playlists'],
  },
  apple: {
    label: 'Apple Music',
    connect: 'musickit',
    derive: true,
    gives: [
      'Library artists',
      'Library songs and their genres',
      'Recently played songs',
      'Heavy rotation',
      'Playlist names',
    ],
    cannot: [
      'Listening time, play counts or the time of each play. Apple does not supply them',
      'Your full history. Only the most recent songs are available',
    ],
    stages: ['recent', 'heavy', 'artists', 'songs', 'playlists'],
  },
} as const;
export type MusicProvider = keyof typeof MUSIC_PROVIDERS;
export const MUSIC_PROVIDER_IDS = Object.keys(MUSIC_PROVIDERS) as [MusicProvider, ...MusicProvider[]];
export const STAGE_LABEL: Record<string, string> = {
  profile: 'Account',
  topArtists: 'Top artists',
  topTracks: 'Top tracks',
  recent: 'Recent plays',
  saved: 'Saved songs',
  playlists: 'Playlists',
  heavy: 'Heavy rotation',
  artists: 'Library artists',
  songs: 'Library songs',
};

/** Files a person can download from their own account with each service. They are the only source of real listening time. */
export const HISTORY_SOURCES = {
  spotify_file: 'Spotify streaming history file',
  apple_file: 'Apple Music play activity file',
  shazam_file: 'Shazam library file',
} as const;
export type HistorySource = keyof typeof HISTORY_SOURCES;

/** One listen. `ms` is time actually heard, and is null where the source does not say. */
export const playSchema = z.object({
  t: z.iso.datetime(),
  ms: z.number().int().min(0).max(864e5).nullable(),
  a: z.string().trim().min(1).max(200),
  n: z.string().trim().min(1).max(300),
  g: z.string().trim().max(60).optional(),
});
export type Play = z.infer<typeof playSchema>;
export const importSchema = z.object({
  source: z.enum(['spotify_file', 'apple_file', 'shazam_file']),
  plays: z.array(playSchema).min(1).max(5000),
});

export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [[]];
  let cell = '',
    q = false;
  const t = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (q) {
      if (c === '"' && t[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') {
      rows.at(-1)!.push(cell);
      cell = '';
    } else if (c === '\n') {
      rows.at(-1)!.push(cell.replace(/\r$/, ''));
      cell = '';
      rows.push([]);
    } else cell += c;
  }
  rows.at(-1)!.push(cell);
  const full = rows.filter((r) => r.some((x) => x.trim()));
  const at = full.findIndex((r) => r.length > 2); // Shazam puts a title line above its header
  if (at < 0) return [];
  const head = full[at]!.map((h) => h.trim());
  return full.slice(at + 1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}
const iso = (v: unknown) => {
  const d = new Date(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(String(v)) ? `${String(v).replace(' ', 'T')}Z` : String(v));
  return Number.isNaN(+d) ? null : d.toISOString();
};
/** Reads a downloaded file in the browser. Only these fields are kept: no IP address, device or location leaves the device. */
export function readHistoryFile(name: string, text: string): { source: HistorySource; plays: Play[]; skipped: number } {
  const out: Play[] = [];
  let skipped = 0,
    source: HistorySource;
  const add = (t: unknown, ms: unknown, a: unknown, n: unknown, g?: unknown) => {
    const p = playSchema.safeParse({
      t: iso(t),
      ms: ms === null ? null : Math.max(0, Math.round(Number(ms))),
      a: String(a ?? '').slice(0, 200),
      n: String(n ?? '').slice(0, 300),
      ...(g ? { g: String(g).slice(0, 60) } : {}),
    });
    if (p.success) out.push(p.data);
    else skipped++;
  };
  if (/\.json$/i.test(name)) {
    source = 'spotify_file';
    const j = JSON.parse(text) as Record<string, unknown>[];
    if (!Array.isArray(j)) throw new Error('That is not a streaming history file.');
    for (const r of j)
      if ('ms_played' in r) add(r.ts, r.ms_played, r.master_metadata_album_artist_name, r.master_metadata_track_name);
      else add(r.endTime, r.msPlayed, r.artistName, r.trackName);
  } else {
    const rows = parseCsv(text);
    const h = Object.keys(rows[0] ?? {});
    const col = (...names: string[]) => h.find((x) => names.includes(x.toLowerCase().replace(/[^a-z]/g, '')));
    const ms = col('playdurationmilliseconds'),
      tag = col('tagtime'),
      title = col('title', 'songname', 'contentname', 'trackname'),
      artist = col('artist', 'artistname', 'containerartistname');
    if (tag && title && artist) {
      source = 'shazam_file';
      for (const r of rows) add(r[tag], null, r[artist], r[title]);
    } else if (ms && title) {
      source = 'apple_file';
      const when = col('eventstarttimestamp', 'eventtimestamp', 'eventreceivedtimestamp'),
        genre = col('genre');
      for (const r of rows) {
        if (!Number(r[ms])) continue;
        add(r[when ?? ''], r[ms], (artist && r[artist]) || 'Artist not in the file', r[title], genre && r[genre]);
      }
    } else throw new Error('We do not recognise this file. Choose the one named in the guide.');
  }
  if (!out.length) throw new Error('No plays were found in this file.');
  return { source, plays: out, skipped };
}

// ---- analytics ----
export interface Listening {
  from: string;
  to: string;
  plays: number;
  /** Time heard, from plays whose source recorded it. Null when none did. */
  hours: number | null;
  timed: number;
  artists: { name: string; plays: number; hours: number | null }[];
  tracks: { name: string; artist: string; plays: number; hours: number | null }[];
  genres: { name: string; plays: number }[];
  genreKnown: number;
  series: { key: string; hours: number; plays: number }[];
  byHour: number[];
  byWeekday: number[];
  discoveries: { name: string; first: string }[];
  evolution: { month: string; artist: string; plays: number }[];
  activeDays: number;
  days: number;
  longestStreak: number;
  milestones: string[];
}
const H = 3_600_000;
const r1 = (x: number) => Math.round(x * 10) / 10;
/** The Monday of the week a day falls in. */
export const weekOf = (d: string) => {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7));
  return x.toISOString().slice(0, 10);
};
/**
 * Everything is counted from the plays passed in. `offset` is minutes ahead of UTC, so days and hours are the listener's own.
 * A play under 30 seconds adds to listening time but not to play counts, so a skipped song is not a favourite.
 */
export function analyse(
  all: Play[],
  o: { from: string; to: string; by?: 'day' | 'week' | 'month'; offset?: number; hidden?: string[] },
): Listening {
  const hide = new Set((o.hidden ?? []).map((x) => x.toLowerCase()));
  const local = all
    .filter((p) => !hide.has(p.a.toLowerCase()))
    .map((p) => ({ ...p, l: new Date(Date.parse(p.t) + (o.offset ?? 0) * 60000).toISOString() }))
    .sort((a, b) => a.t.localeCompare(b.t));
  const first = new Map<string, string>();
  for (const p of local) if (!first.has(p.a)) first.set(p.a, p.l.slice(0, 10));
  const x = local.filter((p) => p.l.slice(0, 10) >= o.from && p.l.slice(0, 10) <= o.to);
  const counted = x.filter((p) => p.ms === null || p.ms >= 30_000),
    timed = x.filter((p) => p.ms !== null);
  const total = timed.reduce((n, p) => n + p.ms!, 0);
  const tally = (key: (p: Play) => string) => {
    const m = new Map<string, { plays: number; ms: number; timed: boolean; p: Play }>();
    for (const p of x) {
      const c = m.get(key(p)) ?? { plays: 0, ms: 0, timed: false, p };
      if (p.ms === null || p.ms >= 30_000) c.plays++;
      if (p.ms !== null) {
        c.ms += p.ms;
        c.timed = true;
      }
      m.set(key(p), c);
    }
    return [...m.values()].filter((c) => c.plays).sort((a, b) => b.plays - a.plays || b.ms - a.ms);
  };
  const hrs = (c: { ms: number; timed: boolean }) => (c.timed ? r1(c.ms / H) : null);
  const genres = new Map<string, number>();
  for (const p of counted) if (p.g) genres.set(p.g, (genres.get(p.g) ?? 0) + 1);
  const by = o.by ?? 'day';
  const bucket = (d: string) => (by === 'day' ? d : by === 'week' ? weekOf(d) : d.slice(0, 7));
  const series = new Map<string, { hours: number; plays: number }>();
  for (let d = new Date(`${o.from}T00:00:00Z`); d.toISOString().slice(0, 10) <= o.to; d.setUTCDate(d.getUTCDate() + 1))
    if (!series.has(bucket(d.toISOString().slice(0, 10))))
      series.set(bucket(d.toISOString().slice(0, 10)), { hours: 0, plays: 0 });
  const byHour = Array<number>(24).fill(0),
    byWeekday = Array<number>(7).fill(0);
  for (const p of x) {
    const s = series.get(bucket(p.l.slice(0, 10)))!;
    s.hours += (p.ms ?? 0) / H;
    if (p.ms === null || p.ms >= 30_000) {
      s.plays++;
      byHour[Number(p.l.slice(11, 13))]!++;
      byWeekday[(new Date(p.l).getUTCDay() + 6) % 7]!++;
    }
  }
  const active = [...new Set(counted.map((p) => p.l.slice(0, 10)))].sort();
  let run = 0,
    best = 0,
    prev = '';
  for (const d of active) {
    run = prev && Date.parse(d) - Date.parse(prev) === 864e5 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  const months = new Map<string, Map<string, number>>();
  for (const p of counted) {
    const m = months.get(p.l.slice(0, 7)) ?? new Map<string, number>();
    m.set(p.a, (m.get(p.a) ?? 0) + 1);
    months.set(p.l.slice(0, 7), m);
  }
  const hours = timed.length ? r1(total / H) : null;
  const milestones: string[] = [];
  const top = <T>(l: T[], v: T) => l.filter((n) => n <= v).at(-1);
  const h = top([10, 50, 100, 250, 500, 1000, 2500, 5000], hours ?? 0),
    a = top([10, 50, 100, 250, 500, 1000], first.size ? new Set(counted.map((p) => p.a)).size : 0),
    s = top([3, 7, 14, 30, 60, 100, 365], best);
  if (h) milestones.push(`${h} hours of music`);
  if (a) milestones.push(`${a} different artists`);
  if (s) milestones.push(`${s} days in a row with music`);
  const unknown = 'Artist not in the file';
  return {
    from: o.from,
    to: o.to,
    plays: counted.length,
    hours,
    timed: timed.length,
    artists: tally((p) => p.a)
      .filter((c) => c.p.a !== unknown)
      .slice(0, 20)
      .map((c) => ({ name: c.p.a, plays: c.plays, hours: hrs(c) })),
    tracks: tally((p) => `${p.a}\n${p.n}`)
      .slice(0, 20)
      .map((c) => ({ name: c.p.n, artist: c.p.a, plays: c.plays, hours: hrs(c) })),
    genres: [...genres]
      .sort((m, n) => n[1] - m[1])
      .slice(0, 12)
      .map(([name, plays]) => ({ name, plays })),
    genreKnown: counted.filter((p) => p.g).length,
    series: [...series].map(([key, v]) => ({ key, hours: r1(v.hours), plays: v.plays })),
    byHour,
    byWeekday,
    discoveries: [...first]
      .filter(([n, d]) => d >= o.from && d <= o.to && n !== unknown)
      .map(([name, d]) => ({ name, first: d }))
      .reverse()
      .slice(0, 20),
    evolution: [...months].map(([month, m]) => {
      const [artist, plays] = [...m].sort((p, q) => q[1] - p[1])[0]!;
      return { month, artist, plays };
    }),
    activeDays: active.length,
    days: Math.round((Date.parse(o.to) - Date.parse(o.from)) / 864e5) + 1,
    longestStreak: best,
    milestones,
  };
}

// ---- choices ----
const show = z.enum(['private', 'connections', 'public']).default('private');
export const musicPrefsSchema = z.object({
  /** Which music may be compared in Match. All off until chosen. */
  match: z
    .object({
      service: z.boolean().default(false),
      history: z.boolean().default(false),
      communities: z.boolean().default(false),
    })
    .prefault({}),
  /** Who may find you: anyone who matches, people in a community you joined, or friends of your connections. */
  audience: z.enum(['everyone', 'communities', 'mutual']).default('everyone'),
  hiddenArtists: z.array(z.string().trim().min(1).max(200)).max(200).default([]),
  /** What appears on the profile, one choice for each figure. */
  profile: z.object({ hours: show, artists: show, genres: show, discoveries: show }).prefault({}),
});
export type MusicPrefs = z.infer<typeof musicPrefsSchema>;

/** What one sync brought back. Only names and links: never audio. */
export interface MusicItem {
  name: string;
  artist?: string;
  album?: string;
  genres?: string[];
  url?: string;
  at?: string;
}
