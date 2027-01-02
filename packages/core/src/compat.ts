import type { Profile, Settings } from './schemas';

export interface MatchSubject {
  profile: Pick<Profile, 'favouriteArtists' | 'favouriteSongs' | 'genres' | 'humour' | 'personality'>;
  settings: Pick<Settings, 'matchOnHumour' | 'matchOnPersonality' | 'matchOnConcerts'>;
  /** Keys of concerts in the wallet, `eventId` or `artist|date`. */
  concerts: string[];
  concertArtists: string[];
  /** From services and files whose rules allow it, and only if the person switched it on. */
  listening?: { artists: string[]; tracks: string[]; albums: string[]; genres: string[] };
  communities?: string[];
}
export interface MatchDimension {
  key: 'music' | 'listening' | 'concerts' | 'communities' | 'humour' | 'personality';
  score: number;
  shared: string[];
}
export interface MatchResult {
  score: number;
  dimensions: MatchDimension[];
  reasons: string[];
}

const norm = (x: string) => x.trim().toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '');
export function shared(a: string[], b: string[]): string[] {
  const keys = new Set(b.map(norm));
  const seen = new Set<string>();
  return a.filter((x) => {
    const k = norm(x);
    if (!keys.has(k) || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
/** Overlap relative to the shorter list, damped so one shared item out of one does not read as a perfect match. */
function overlap(a: string[], b: string[]) {
  const hit = shared(a, b);
  const min = Math.min(new Set(a.map(norm)).size, new Set(b.map(norm)).size);
  return { hit, score: min ? hit.length / Math.max(min, 3) : 0, known: min > 0 };
}
export const joinList = (x: string[], max = 3) => {
  const v = x.slice(0, max);
  return v.length < 2 ? (v[0] ?? '') : `${v.slice(0, -1).join(', ')} and ${v.at(-1)}`;
};

export const WEIGHTS = { music: 5, listening: 4, concerts: 3, communities: 2, humour: 2, personality: 1 };

/**
 * Compares only what both people supplied and both opted in to. Every reason is built from a shared
 * item, so an explanation can never claim something that is not in both profiles.
 */
export function match(a: MatchSubject, b: MatchSubject): MatchResult {
  const dimensions: MatchDimension[] = [];
  const reasons: string[] = [];

  const artists = overlap(a.profile.favouriteArtists, b.profile.favouriteArtists);
  const songs = overlap(a.profile.favouriteSongs, b.profile.favouriteSongs);
  const genres = overlap(a.profile.genres, b.profile.genres);
  const parts = [
    [artists, 3],
    [genres, 2],
    [songs, 1],
  ] as const;
  const known = parts.filter(([p]) => p.known);
  if (known.length) {
    const score = known.reduce((n, [p, w]) => n + p.score * w, 0) / known.reduce((n, [, w]) => n + w, 0);
    dimensions.push({ key: 'music', score, shared: [...artists.hit, ...genres.hit, ...songs.hit] });
    if (artists.hit.length) reasons.push(`You both love ${joinList(artists.hit)}`);
    if (genres.hit.length) reasons.push(`You both enjoy ${joinList(genres.hit)}`);
    if (songs.hit.length)
      reasons.push(`${joinList(songs.hit, 2)} ${songs.hit.length > 1 ? 'are' : 'is'} on both your lists`);
  }
  const la = a.listening,
    lb = b.listening;
  if (la?.artists.length && lb?.artists.length) {
    const ar = overlap(la.artists, lb.artists),
      tr = overlap(la.tracks, lb.tracks),
      al = overlap(la.albums, lb.albums),
      ge = overlap(la.genres, lb.genres);
    // Listening lists are long, so ten artists in common is already as close as this gets.
    const few = (hit: string[], n: number) => Math.min(1, hit.length / n);
    dimensions.push({
      key: 'listening',
      score: few(ar.hit, 10) * 0.5 + few(tr.hit, 10) * 0.2 + few(al.hit, 5) * 0.1 + few(ge.hit, 4) * 0.2,
      shared: [...ar.hit.slice(0, 12), ...tr.hit.slice(0, 6)],
    });
    if (ar.hit.length) reasons.push(`You both listen to ${joinList(ar.hit)}`);
    if (tr.hit.length) reasons.push(`You have both played ${joinList(tr.hit, 2)}`);
    if (al.hit.length)
      reasons.push(`${joinList(al.hit, 2)} ${al.hit.length > 1 ? 'are' : 'is'} in both your libraries`);
  }
  if (a.settings.matchOnConcerts && b.settings.matchOnConcerts && a.concerts.length && b.concerts.length) {
    const same = a.concerts.filter((c) => b.concerts.includes(c));
    const acts = shared(a.concertArtists, b.concertArtists);
    dimensions.push({ key: 'concerts', score: Math.min(1, same.length * 0.5 + acts.length * 0.25), shared: acts });
    if (same.length)
      reasons.push(`You were at ${same.length === 1 ? 'the same concert' : `${same.length} of the same concerts`}`);
    else if (acts.length) reasons.push(`You have both seen ${joinList(acts)} live`);
  }
  if (a.communities?.length && b.communities?.length) {
    const c = shared(a.communities, b.communities);
    dimensions.push({ key: 'communities', score: Math.min(1, c.length / 3), shared: c });
    if (c.length) reasons.push(`You are both in ${joinList(c)}`);
  }
  if (a.settings.matchOnHumour && b.settings.matchOnHumour) {
    const h = overlap(a.profile.humour, b.profile.humour);
    if (h.known) dimensions.push({ key: 'humour', score: Math.min(1, h.score), shared: h.hit });
    if (h.hit.length) reasons.push(`You share a taste for ${joinList(h.hit.map((x) => x.toLowerCase()))} humour`);
  }
  if (a.settings.matchOnPersonality && b.settings.matchOnPersonality) {
    const pa = a.profile.personality as Record<string, number>,
      pb = b.profile.personality as Record<string, number>;
    const ids = Object.keys(pa).filter((k) => k in pb);
    if (ids.length >= 3) {
      const diff = ids.reduce((n, k) => n + Math.abs(pa[k]! - pb[k]!), 0) / (ids.length * 4);
      dimensions.push({ key: 'personality', score: 1 - diff, shared: [] });
      if (1 - diff >= 0.75) reasons.push('You answered the concert-style questions alike');
    }
  }
  const w = dimensions.reduce((n, d) => n + WEIGHTS[d.key], 0);
  const score = w ? Math.round((dimensions.reduce((n, d) => n + d.score * WEIGHTS[d.key], 0) / w) * 100) : 0;
  return { score: reasons.length ? score : 0, dimensions, reasons };
}

/** Artists the other person openly favours that you have not listed. Each one names who it came from. */
export const artistsToTry = (a: MatchSubject, b: MatchSubject) => {
  const mine = new Set([...a.profile.favouriteArtists, ...(a.listening?.artists ?? []), ...a.concertArtists].map(norm));
  return b.profile.favouriteArtists.filter((x) => !mine.has(norm(x))).slice(0, 3);
};
/** Openers that need no AI: one per real shared item. */
export function sharedStarters(m: MatchResult): string[] {
  const out: string[] = [];
  const music = m.dimensions.find((d) => d.key === 'music')?.shared ?? [];
  const acts = m.dimensions.find((d) => d.key === 'concerts')?.shared ?? [];
  if (acts[0]) out.push(`You have seen ${acts[0]} live too. What was your favourite moment?`);
  if (music[0]) out.push(`I saw ${music[0]} on your profile. What got you into it?`);
  if (music[1]) out.push(`${music[0]} or ${music[1]}, if you could only keep one?`);
  return out;
}
