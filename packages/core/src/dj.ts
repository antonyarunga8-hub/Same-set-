/** Audio analysis and mixing maths. Everything here works on real samples; nothing is looked up or guessed. */

export const NOTES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;
export interface Key {
  tonic: number;
  minor: boolean;
}
export const keyName = (k: Key) => `${NOTES[k.tonic]} ${k.minor ? 'minor' : 'major'}`;
/** Camelot numbers climb by one for each fifth. 8B is C major and 8A is A minor. */
export const camelot = (k: Key) => `${((k.minor ? k.tonic + 3 : k.tonic) * 7 + 8) % 12 || 12}${k.minor ? 'A' : 'B'}`;
export function keyFromCamelot(c: string): Key | null {
  const m = /^(1[0-2]|[1-9])([AB])$/.exec(c);
  if (!m) return null;
  for (let tonic = 0; tonic < 12; tonic++) {
    const k = { tonic, minor: m[2] === 'A' };
    if (camelot(k) === c) return k;
  }
  return null;
}
/** The usual harmonic moves: same key, one step either way round the wheel, or the relative major or minor. */
export function harmonicMoves(c: string): string[] {
  const n = parseInt(c, 10),
    l = c.slice(-1);
  return [c, `${n === 1 ? 12 : n - 1}${l}`, `${n === 12 ? 1 : n + 1}${l}`, `${n}${l === 'A' ? 'B' : 'A'}`];
}
/** Changing speed changes pitch, as on a turntable. At +6% a track is about one semitone higher. */
export const semitones = (rate: number) => 12 * Math.log2(rate);
export const shiftKey = (k: Key, rate: number): Key => ({
  ...k,
  tonic: (((k.tonic + Math.round(semitones(rate))) % 12) + 12) % 12,
});

export interface Peaks {
  /** Loudest sample in each slice, 0 to 1. */
  all: Float32Array;
  /** The same for the bass alone, so kicks stand out in the picture. */
  low: Float32Array;
  perSecond: number;
}
export function peaks(x: Float32Array, rate: number, perSecond = 150): Peaks {
  const step = rate / perSecond,
    n = Math.ceil(x.length / step);
  const all = new Float32Array(n),
    low = new Float32Array(n);
  const k = 1 - Math.exp((-2 * Math.PI * 150) / rate);
  let lp = 0;
  for (let i = 0; i < x.length; i++) {
    lp += k * (x[i]! - lp);
    const j = Math.floor(i / step);
    const a = Math.abs(x[i]!),
      b = Math.abs(lp);
    if (a > all[j]!) all[j] = a;
    if (b > low[j]!) low[j] = b;
  }
  return { all, low, perSecond };
}

/** Noise measures up to 0.04 and the least regular practice track 0.11, so the line sits between them. */
export const CLEAR_PULSE = 0.08;
export interface Beats {
  bpm: number;
  /** Seconds from the start to the first beat. */
  offset: number;
  /** 0 to 1. Below CLEAR_PULSE the grid should be set by hand. */
  confidence: number;
}
/** Onset strength: how much louder each 1/200 s is than the one before, in bass and overall. */
function onsets(x: Float32Array, rate: number, hz: number) {
  const hop = rate / hz,
    n = Math.floor(x.length / hop);
  const e = new Float32Array(n);
  const k = 1 - Math.exp((-2 * Math.PI * 180) / rate);
  let lp = 0,
    pl = 0,
    pa = 0;
  for (let f = 0; f < n; f++) {
    let l = 0,
      a = 0;
    const s = Math.floor(f * hop),
      t = Math.floor((f + 1) * hop);
    for (let i = s; i < t; i++) {
      lp += k * (x[i]! - lp);
      l += lp * lp;
      a += x[i]! * x[i]!;
    }
    l = Math.log1p(20 * Math.sqrt(l / (t - s)));
    a = Math.log1p(20 * Math.sqrt(a / (t - s)));
    if (f) e[f] = Math.max(0, l - pl) * 2 + Math.max(0, a - pa);
    pl = l;
    pa = a;
  }
  let mean = 0;
  for (const v of e) mean += v / n;
  for (let i = 0; i < n; i++) e[i] = e[i]! - mean;
  return e;
}
export function findBeats(x: Float32Array, rate: number, range: [number, number] = [70, 180]): Beats {
  const hz = 200;
  const e = onsets(x.subarray(0, Math.min(x.length, rate * 120)), rate, hz);
  const n = e.length;
  if (n < hz * 4) return { bpm: 0, offset: 0, confidence: 0 };
  let zero = 0;
  for (const v of e) zero += v * v;
  if (zero < 1e-6) return { bpm: 0, offset: 0, confidence: 0 };
  const ac = (lag: number) => {
    const i0 = Math.floor(lag),
      f = lag - i0;
    let s = 0;
    for (let i = 0; i + i0 + 1 < n; i++) s += e[i]! * (e[i + i0]! * (1 - f) + e[i + i0 + 1]! * f);
    return s / (n - lag);
  };
  let best = { bpm: 0, s: -Infinity };
  const score = (bpm: number) => {
    const lag = (60 * hz) / bpm;
    // Agreement over one, two and four beats; a mild preference for tempos people dance to.
    return (ac(lag) + ac(lag * 2) * 0.8 + ac(lag * 4) * 0.8) * Math.exp(-0.5 * (Math.log2(bpm / 120) / 0.9) ** 2);
  };
  for (let b = range[0]; b <= range[1]; b += 0.5) {
    const s = score(b);
    if (s > best.s) best = { bpm: b, s };
  }
  const strength = ac((60 * hz) / best.bpm) / (zero / n);
  // Fine search: fold the whole track onto one beat. The right tempo gives the sharpest pile-up, off-beats and swing included.
  const B = 48;
  const fold = (bpm: number) => {
    const p = (60 * hz) / bpm,
      bins = new Float64Array(B);
    for (let i = 0; i < n; i++)
      if (e[i]! > 0) {
        const at = ((i % p) / p) * B,
          j = Math.floor(at),
          f = at - j;
        bins[j % B]! += e[i]! * (1 - f);
        bins[(j + 1) % B]! += e[i]! * f;
      }
    return bins;
  };
  let fine = { bpm: best.bpm, m: -1 };
  for (let b = best.bpm - 1.5; b <= best.bpm + 1.5; b += 0.01) {
    const m = fold(b).reduce((s, v) => s + v * v, 0);
    if (m > fine.m) fine = { bpm: b, m };
  }
  const bpm = Math.round(fine.bpm * 100) / 100;
  // Where the beat falls: the position in the cycle with the most onset energy.
  const bins = fold(bpm);
  let at = 0;
  for (let i = 0; i < B; i++) if (bins[i]! > bins[at]!) at = i;
  const l = bins[(at + B - 1) % B]!,
    r = bins[(at + 1) % B]!;
  const pos = (at + (r - l) / (2 * (2 * bins[at]! - l - r) || 1) + B) % B;
  return { bpm, offset: (pos / B) * (60 / bpm), confidence: Math.max(0, Math.min(1, strength)) };
}

const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
/**
 * Key by the Krumhansl and Kessler profiles: which of the 24 keys best fits the notes that sound most. On 24 test renders it
 * names the key or its relative 20 times, so the studio always calls this an estimate and lets people correct it.
 */
export function findKey(x: Float32Array, rate: number): (Key & { confidence: number }) | null {
  const step = Math.max(1, Math.floor(rate / 11025)),
    sr = rate / step,
    N = 4096;
  const chroma = new Float64Array(12);
  const total = Math.floor(x.length / step);
  const frames = Math.min(60, Math.floor(total / N));
  if (!frames) return null;
  const buf = new Float64Array(N);
  for (let f = 0; f < frames; f++) {
    const start = Math.floor((f * (total - N)) / Math.max(1, frames - 1 || 1));
    for (let i = 0; i < N; i++) {
      let s = 0;
      for (let j = 0; j < step; j++) s += x[(start + i) * step + j] ?? 0;
      buf[i] = (s / step) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
    }
    for (let m = 48; m < 84; m++) {
      // Goertzel: the energy at exactly one note's frequency
      const w = (2 * Math.PI * 440 * 2 ** ((m - 69) / 12)) / sr,
        c = 2 * Math.cos(w);
      let a = 0,
        b = 0;
      for (let i = 0; i < N; i++) {
        const t = buf[i]! + c * a - b;
        b = a;
        a = t;
      }
      chroma[m % 12]! += Math.sqrt(Math.max(0, a * a + b * b - c * a * b));
    }
  }
  const corr = (p: number[], r: number) => {
    const mp = p.reduce((n, v) => n + v, 0) / 12,
      mc = chroma.reduce((n, v) => n + v, 0) / 12;
    let s = 0,
      a = 0,
      b = 0;
    for (let i = 0; i < 12; i++) {
      const u = p[i]! - mp,
        v = chroma[(i + r) % 12]! - mc;
      s += u * v;
      a += u * u;
      b += v * v;
    }
    return b ? s / Math.sqrt(a * b) : 0;
  };
  const all = Array.from({ length: 24 }, (_, i) => ({
    tonic: i % 12,
    minor: i > 11,
    s: corr(i > 11 ? MINOR : MAJOR, i % 12),
  })).sort((a, b) => b.s - a.s);
  return all[0]!.s > 0
    ? { tonic: all[0]!.tonic, minor: all[0]!.minor, confidence: Math.min(1, (all[0]!.s - all[1]!.s) * 5) }
    : null;
}
/** How far deck B's beat is from deck A's, in beats, from -0.5 (early) to 0.5 (late). */
export function beatGap(a: { t: number; bpm: number; offset: number }, b: { t: number; bpm: number; offset: number }) {
  const pa = ((a.t - a.offset) * a.bpm) / 60,
    pb = ((b.t - b.offset) * b.bpm) / 60;
  const d = pa - pb;
  return d - Math.round(d);
}

/** What happened in a mix, measured four times a second while both decks could be heard. */
export interface Blend {
  at: number;
  seconds: number;
  gapMs: number;
  tempoPct: number;
  phrase: boolean;
  clipped: boolean;
  harmonic: boolean | null;
}
export function reviewMix(blends: Blend[]): { score: number | null; notes: string[] } {
  const long = blends.filter((b) => b.seconds >= 4);
  if (!long.length)
    return {
      score: null,
      notes: ['Both tracks were never heard together for four seconds or more, so there is nothing to review.'],
    };
  const notes: string[] = [];
  let s = 0;
  for (const [i, b] of long.entries()) {
    const who = long.length > 1 ? `Blend ${i + 1}: ` : '';
    let p = 0;
    if (b.gapMs <= 20) p += 45;
    else if (b.gapMs <= 50) p += 25;
    notes.push(
      `${who}the beats were ${Math.round(b.gapMs)} ms apart on average. ${b.gapMs <= 20 ? 'That is tight.' : b.gapMs <= 50 ? 'You can hear it. Nudge earlier.' : 'That sounds like a double kick. Match the tempo first, then nudge.'}`,
    );
    if (b.tempoPct <= 0.1) p += 25;
    else if (b.tempoPct <= 0.5) p += 12;
    if (b.tempoPct > 0.1)
      notes.push(`${who}the tempos differed by ${b.tempoPct.toFixed(2)}%, so the beats drift apart.`);
    if (b.phrase) p += 20;
    else notes.push(`${who}the new track did not start on a 16-beat phrase.`);
    if (!b.clipped) p += 10;
    else notes.push(`${who}the output clipped. Turn the gains down.`);
    if (b.harmonic === false)
      notes.push(`${who}the keys are not neighbours on the Camelot wheel. Listen for clashes; it can still work.`);
    s += p;
  }
  return { score: Math.round(s / long.length), notes: notes.map((n) => n[0]!.toUpperCase() + n.slice(1)) };
}

/** Average loudness of each 16-beat phrase, 0 to 1 against the loudest, to show where a track rises and rests. */
export function phraseEnergy(x: Float32Array, rate: number, b: { bpm: number; offset: number }): number[] {
  const len = (16 * 60 * rate) / b.bpm,
    out: number[] = [];
  for (let s = b.offset * rate; s + len / 2 < x.length; s += len) {
    let e = 0,
      n = 0;
    for (let i = Math.floor(s); i < Math.min(x.length, s + len); i += 4) {
      e += x[i]! * x[i]!;
      n++;
    }
    out.push(Math.sqrt(e / n));
  }
  const top = Math.max(...out, 1e-9);
  return out.map((v) => v / top);
}
export interface DeckNow {
  playing: boolean;
  /** How much of the deck reaches the room, 0 to 1. */
  level: number;
  t: number;
  /** The track's own tempo. */
  bpm: number;
  offset: number;
  rate: number;
  key: Key | null;
  startedAt: number;
  startedOnPhrase: boolean;
  synced: boolean;
  low: number;
}
/** Watches two or more decks and writes down each time two are heard together. It only reports what it measured. */
export class MixLog {
  blends: (Blend & { synced: boolean; bassSwap: boolean })[] = [];
  private open?: {
    at: number;
    n: number;
    gap: number;
    tempo: number;
    clipped: boolean;
    phrase: boolean;
    harmonic: boolean | null;
    synced: boolean;
    ids: string;
    lows: [number, number];
    swap: boolean;
  };
  add(t: number, decks: DeckNow[], clipped: boolean) {
    const l = decks
      .map((d, i) => ({ d, i }))
      .filter(({ d }) => d.playing && d.level > 0.1 && d.bpm > 0)
      .sort((a, b) => b.d.level - a.d.level)
      .slice(0, 2)
      .sort((a, b) => a.i - b.i);
    const ids = l.length === 2 ? l.map((x) => x.i).join() : '';
    if (this.open && this.open.ids !== ids) this.close(t);
    if (!ids) return;
    const [a, b] = l.map((x) => x.d) as [DeckNow, DeckNow];
    const ea = a.bpm * a.rate,
      eb = b.bpm * b.rate;
    const into = a.startedAt > b.startedAt ? a : b;
    const o = (this.open ??= {
      at: t,
      n: 0,
      gap: 0,
      tempo: 0,
      clipped: false,
      phrase: into.startedOnPhrase,
      harmonic:
        a.key && b.key
          ? harmonicMoves(camelot(shiftKey(a.key, a.rate))).includes(camelot(shiftKey(b.key, b.rate)))
          : null,
      synced: false,
      ids,
      lows: [a.low, b.low],
      swap: false,
    });
    o.n++;
    o.gap += Math.abs(beatGap(a, b)) * (60000 / ea);
    o.tempo += (Math.abs(ea - eb) / ea) * 100;
    o.clipped ||= clipped;
    o.synced ||= a.synced || b.synced;
    // A swap: one bass was clearly down at first and the other is clearly down now.
    const d0 = o.lows[0] - o.lows[1],
      d1 = a.low - b.low;
    o.swap ||= Math.abs(d0) >= 9 && Math.abs(d1) >= 9 && Math.sign(d0) !== Math.sign(d1);
  }
  close(t: number) {
    const o = this.open;
    this.open = undefined;
    if (o && o.n > 1)
      this.blends.push({
        at: o.at,
        seconds: t - o.at,
        gapMs: o.gap / o.n,
        tempoPct: o.tempo / o.n,
        phrase: o.phrase,
        clipped: o.clipped,
        harmonic: o.harmonic,
        synced: o.synced,
        bassSwap: o.swap,
      });
  }
}
export const CHALLENGES = [
  {
    id: 'by-ear',
    title: 'By ear',
    text: 'Hold two tracks within 20 ms for 15 seconds without Sync.',
    pass: (b: MixLog['blends']) => b.some((x) => !x.synced && x.seconds >= 15 && x.gapMs <= 20),
  },
  {
    id: 'on-phrase',
    title: 'On the phrase',
    text: 'Make three blends that each start on a 16-beat phrase.',
    pass: (b: MixLog['blends']) => b.filter((x) => x.phrase && x.seconds >= 4).length >= 3,
  },
  {
    id: 'bass-swap',
    title: 'Bass swap',
    text: 'Start with one bass down and finish with the other down, without clipping.',
    pass: (b: MixLog['blends']) => b.some((x) => x.bassSwap && !x.clipped),
  },
  {
    id: 'in-key',
    title: 'In key',
    text: 'Blend two tracks that are neighbours on the Camelot wheel for 15 seconds.',
    pass: (b: MixLog['blends']) => b.some((x) => x.harmonic === true && x.seconds >= 15),
  },
] as const;
