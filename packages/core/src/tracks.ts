import type { Key } from './dj';

/**
 * Original practice music, made by this code for Same Set. Because we write every note, the tempo and key are facts, not
 * estimates, and no one else's rights are involved.
 */
export interface PracticeTrack {
  id: string;
  title: string;
  genre: string;
  bpm: number;
  key: Key;
  /** Four chords, as steps above the tonic. */
  chords: number[];
  swing: number;
  beat: 'four' | 'broken' | 'log';
  seed: number;
}
export const PRACTICE_TRACKS: PracticeTrack[] = [
  {
    id: 'harbour-lights',
    title: 'Harbour Lights',
    genre: 'House',
    bpm: 122,
    key: { tonic: 9, minor: true },
    chords: [0, 8, 3, 10],
    swing: 0,
    beat: 'four',
    seed: 11,
  },
  {
    id: 'night-bus',
    title: 'Night Bus',
    genre: 'House',
    bpm: 124,
    key: { tonic: 4, minor: true },
    chords: [0, 3, 8, 10],
    swing: 0.06,
    beat: 'four',
    seed: 23,
  },
  {
    id: 'red-earth',
    title: 'Red Earth',
    genre: 'Amapiano',
    bpm: 113,
    key: { tonic: 2, minor: true },
    chords: [0, 5, 3, 7],
    swing: 0.1,
    beat: 'log',
    seed: 37,
  },
  {
    id: 'corner-shop',
    title: 'Corner Shop',
    genre: 'Hip-hop',
    bpm: 92,
    key: { tonic: 0, minor: false },
    chords: [0, 9, 5, 7],
    swing: 0.14,
    beat: 'broken',
    seed: 41,
  },
];
export const PRACTICE_BARS = 64;
/** Sections in bars. Each starts on a 16-bar line, so phrase matching can be practised for real. */
export const SECTIONS = [
  { name: 'Intro', from: 0, drums: 1, bass: 0, chords: 0 },
  { name: 'Groove', from: 16, drums: 1, bass: 1, chords: 1 },
  { name: 'Break', from: 32, drums: 0, bass: 0, chords: 1 },
  { name: 'Drop', from: 40, drums: 1, bass: 1, chords: 1 },
  { name: 'Outro', from: 56, drums: 1, bass: 0, chords: 0 },
] as const;
export const trackSeconds = (t: PracticeTrack, bars = PRACTICE_BARS) => (bars * 4 * 60) / t.bpm;
const freq = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

function rng(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
type Hit = (out: Float32Array, at: number, rate: number, vol: number, r: () => number) => void;
const hit =
  (len: number, f: (t: number, r: () => number) => number): Hit =>
  (out, at, rate, vol, r) => {
    const n = Math.min(Math.floor(len * rate), out.length - at);
    for (let i = 0; i < n; i++) out[at + i]! += f(i / rate, r) * vol;
  };
export const SOUNDS = {
  kick: hit(0.32, (t) => Math.sin(2 * Math.PI * (48 * t + 9 * (1 - Math.exp(-t * 28)))) * Math.exp(-t * 11)),
  clap: hit(0.2, (t, r) => (r() * 2 - 1) * Math.exp(-t * 24) * (t < 0.03 ? 0.6 + 0.4 * Math.sin(t * 600) : 1)),
  hat: hit(0.06, (t, r) => (r() * 2 - 1) * Math.exp(-t * 70)),
  log: hit(0.3, (t) => Math.sin(2 * Math.PI * (73 * t + 3 * (1 - Math.exp(-t * 40)))) * Math.exp(-t * 9)),
} as const;
export type Sound = keyof typeof SOUNDS;

function note(out: Float32Array, rate: number, at: number, secs: number, midi: number, vol: number, bright: number) {
  const f = freq(midi),
    n = Math.min(Math.floor(secs * rate), out.length - at);
  for (let i = 0; i < n; i++) {
    const t = i / rate,
      env = Math.min(1, t * 120) * Math.min(1, (secs - t) * 40) * Math.exp(-t * 1.2);
    const p = 2 * Math.PI * f * t;
    out[at + i]! += (Math.sin(p) + bright * (Math.sin(2 * p) * 0.4 + Math.sin(3 * p) * 0.2)) * env * vol;
  }
}
/** Renders a track in mono. Parts can be left out to make an instrumental or a drum loop. */
export function renderTrack(
  t: PracticeTrack,
  rate: number,
  o: { bars?: number; from?: number; parts?: ('drums' | 'bass' | 'chords')[] } = {},
): Float32Array {
  const bars = o.bars ?? PRACTICE_BARS,
    from = o.from ?? 0,
    beat = 60 / t.bpm;
  const out = new Float32Array(Math.round(bars * 4 * beat * rate));
  const r = rng(t.seed);
  const on = (p: 'drums' | 'bass' | 'chords') => !o.parts || o.parts.includes(p);
  const at = (bar: number, sixteenth: number) =>
    Math.round((bar * 4 + sixteenth / 4 + (sixteenth % 2 ? t.swing / 2 : 0)) * beat * rate);
  const root = 36 + t.key.tonic;
  for (let b = 0; b < bars; b++) {
    const abs = b + from,
      s = [...SECTIONS].reverse().find((x) => abs >= x.from)!;
    const play = (k: Sound, at16: number, v: number) => SOUNDS[k](out, at(b, at16), rate, v, r);
    if (s.drums && on('drums')) {
      for (const k of t.beat === 'broken' ? [0, 7, 10] : [0, 4, 8, 12]) play('kick', k, 0.62);
      for (const k of [4, 12]) play('clap', k, 0.2);
      for (let k = 2; k < 16; k += t.beat === 'broken' ? 2 : 4) play('hat', k, 0.14);
      if (t.beat === 'log') for (const k of [3, 6, 11, 14]) play('log', k, 0.3);
    }
    const c = root + t.chords[Math.floor(abs / 2) % 4]!;
    if (s.bass && on('bass'))
      for (const k of t.beat === 'broken' ? [0, 6, 10] : [2, 6, 10, 14])
        note(out, rate, at(b, k), beat * 0.45, c, 0.26, 0.5);
    if (s.chords && on('chords')) {
      // Thirds come from the scale, so every chord belongs to the key.
      const scale = t.key.minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
      const d = scale.indexOf(t.chords[Math.floor(abs / 2) % 4]!);
      const tone = (n: number) => root + 24 + scale[(d + n) % 7]! + 12 * Math.floor((d + n) / 7);
      for (const n of [0, 2, 4]) note(out, rate, at(b, 0), beat * 3.6, tone(n), 0.07, 0.6);
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i]! * 1.1);
  return out;
}
export function wav(x: Float32Array, rate: number): ArrayBuffer {
  const b = new ArrayBuffer(44 + x.length * 2),
    v = new DataView(b);
  const s = (o: number, t: string) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  s(0, 'RIFF');
  v.setUint32(4, 36 + x.length * 2, true);
  s(8, 'WAVEfmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  s(36, 'data');
  v.setUint32(40, x.length * 2, true);
  for (let i = 0; i < x.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i]!)) * 32767, true);
  return b;
}
/** A one-track MIDI file of the chords, to open in any music program. */
export function chordMidi(t: PracticeTrack): Uint8Array<ArrayBuffer> {
  const ev: number[] = [0, 0xff, 0x51, 3, ...[16, 8, 0].map((s) => (Math.round(6e7 / t.bpm) >> s) & 255)];
  const scale = t.key.minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
  for (const c of t.chords) {
    const d = scale.indexOf(c),
      ns = [0, 2, 4].map((n) => 60 + t.key.tonic + scale[(d + n) % 7]! + 12 * Math.floor((d + n) / 7));
    ns.forEach((n) => ev.push(0, 0x90, n, 84));
    ns.forEach((n, i) => ev.push(...(i ? [0] : [0x87, 0x40]), 0x80, n, 0)); // 960 ticks: two bars at 120 a beat
  }
  ev.push(0, 0xff, 0x2f, 0);
  const len = (n: number) => [24, 16, 8, 0].map((s) => (n >> s) & 255);
  const txt = (s: string) => [...s].map((c) => c.charCodeAt(0));
  return new Uint8Array([...txt('MThd'), ...len(6), 0, 0, 0, 1, 0, 120, ...txt('MTrk'), ...len(ev.length), ...ev]);
}
