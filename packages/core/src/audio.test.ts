import { describe, expect, it } from 'vitest';
import {
  beatGap,
  camelot,
  CLEAR_PULSE,
  chordMidi,
  findBeats,
  findKey,
  harmonicMoves,
  keyFromCamelot,
  peaks,
  PRACTICE_TRACKS,
  renderTrack,
  reviewMix,
  semitones,
  shiftKey,
  trackSeconds,
  wav,
} from './index';

const RATE = 22050;
describe('audio analysis on music whose tempo and key are known', () => {
  for (const t of PRACTICE_TRACKS) {
    const x = renderTrack(t, RATE, { bars: 24 });
    it(`finds the tempo and first beat of ${t.title}`, () => {
      const b = findBeats(x, RATE);
      expect(Math.abs(b.bpm - t.bpm)).toBeLessThan(0.1);
      const beat = 60 / b.bpm,
        off = b.offset % beat;
      expect(Math.min(off, beat - off)).toBeLessThan(0.03);
      expect(b.confidence).toBeGreaterThan(CLEAR_PULSE);
    });
  }
  it('names the key or its relative in at least 20 of 24 renders', () => {
    let good = 0;
    for (const t of PRACTICE_TRACKS)
      for (let tonic = 0; tonic < 12; tonic += 2) {
        const key = { ...t.key, tonic };
        const k = camelot(findKey(renderTrack({ ...t, key }, RATE, { bars: 16, from: 16 }), RATE)!);
        if (k.slice(0, -1) === camelot(key).slice(0, -1)) good++;
      }
    expect(good).toBeGreaterThanOrEqual(20);
  }, 60_000);
  it('does not invent a tempo or key for silence', () => {
    const s = new Float32Array(RATE * 10);
    expect(findBeats(s, RATE)).toEqual({ bpm: 0, offset: 0, confidence: 0 });
    expect(findKey(s, RATE)).toBeNull();
  });
  it('is unsure about noise', () => {
    let n = 1;
    const x = Float32Array.from(
      { length: RATE * 12 },
      () => ((n = (n * 16807) % 2147483647) / 2147483647) * 0.5 - 0.25,
    );
    expect(findBeats(x, RATE).confidence).toBeLessThan(CLEAR_PULSE);
  });
  it('draws the waveform from the samples', () => {
    const x = new Float32Array(1000);
    x[250] = -0.8;
    const p = peaks(x, 1000, 10);
    expect(p.all).toHaveLength(10);
    expect(p.all[2]).toBeCloseTo(0.8);
    expect(p.all[5]).toBe(0);
  });
});
describe('mixing maths', () => {
  it('maps keys to the Camelot wheel and back', () => {
    expect(camelot({ tonic: 9, minor: true })).toBe('8A');
    expect(camelot({ tonic: 0, minor: false })).toBe('8B');
    expect(camelot({ tonic: 4, minor: false })).toBe('12B');
    expect(camelot({ tonic: 8, minor: true })).toBe('1A');
    for (let tonic = 0; tonic < 12; tonic++)
      for (const minor of [true, false]) expect(keyFromCamelot(camelot({ tonic, minor }))).toEqual({ tonic, minor });
    expect(harmonicMoves('12A')).toEqual(['12A', '11A', '1A', '12B']);
    expect(keyFromCamelot('13A')).toBeNull();
  });
  it('shifts the key with the speed', () => {
    expect(semitones(2)).toBe(12);
    expect(shiftKey({ tonic: 11, minor: true }, 1.0595)).toEqual({ tonic: 0, minor: true });
    expect(shiftKey({ tonic: 0, minor: true }, 1 / 1.0595).tonic).toBe(11);
  });
  it('measures how far apart two beats are', () => {
    expect(beatGap({ t: 10, bpm: 120, offset: 0 }, { t: 3, bpm: 120, offset: 0 })).toBeCloseTo(0);
    expect(beatGap({ t: 10.1, bpm: 120, offset: 0 }, { t: 3, bpm: 120, offset: 0 })).toBeCloseTo(0.2);
  });
  it('reviews only what was measured', () => {
    expect(reviewMix([]).score).toBeNull();
    const b = { at: 0, seconds: 20, gapMs: 8, tempoPct: 0, phrase: true, clipped: false, harmonic: true };
    expect(reviewMix([b]).score).toBe(100);
    expect(reviewMix([{ ...b, gapMs: 90, clipped: true }]).score).toBe(45);
  });
});
it('writes files other programs can read', () => {
  const t = PRACTICE_TRACKS[0]!;
  const w = new DataView(wav(new Float32Array([0, 1, -1]), 44100));
  expect(w.byteLength).toBe(50);
  expect(w.getUint32(24, true)).toBe(44100);
  expect(w.getInt16(46, true)).toBe(32767);
  expect(renderTrack(t, 8000).length / 8000).toBeCloseTo(trackSeconds(t), 2);
  const m = chordMidi(t);
  expect(new TextDecoder().decode(m.slice(0, 4))).toBe('MThd');
  expect(new DataView(m.buffer).getUint32(18)).toBe(m.length - 22);
});
