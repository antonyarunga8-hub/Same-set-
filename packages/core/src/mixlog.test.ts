import { describe, expect, it } from 'vitest';
import { CHALLENGES, keyFromCamelot, MixLog, phraseEnergy, PRACTICE_TRACKS, renderTrack, type DeckNow } from './index';

const deck = (o: Partial<DeckNow> = {}): DeckNow => ({
  playing: true,
  level: 0.8,
  t: 0,
  bpm: 120,
  offset: 0,
  rate: 1,
  key: keyFromCamelot('8A'),
  startedAt: 0,
  startedOnPhrase: false,
  synced: false,
  low: 0,
  ...o,
});
/** Plays two decks for some seconds, four looks a second, with deck B `late` seconds behind the beat. */
function mix(seconds: number, late: number, b: Partial<DeckNow> = {}, lows?: (i: number) => [number, number]) {
  const l = new MixLog();
  for (let i = 0; i <= seconds * 4; i++) {
    const t = i / 4,
      [la, lb] = lows?.(t) ?? [0, 0];
    l.add(t, [deck({ t, low: la }), deck({ t: t + late, startedAt: 1, low: lb, ...b })], false);
  }
  l.close(seconds);
  return l.blends;
}
const passes = (id: string, b: MixLog['blends']) => CHALLENGES.find((c) => c.id === id)!.pass(b);

describe('the mix log', () => {
  it('measures the gap and the length of a blend', () => {
    const [b] = mix(20, 0.03);
    expect(b!.gapMs).toBeCloseTo(30, 0);
    expect(b!.seconds).toBe(20);
    expect(b!.tempoPct).toBe(0);
    expect(b!.harmonic).toBe(true);
  });
  it('ignores a deck nobody can hear, and one without a known tempo', () => {
    expect(mix(10, 0, { level: 0.05 })).toEqual([]);
    expect(mix(10, 0, { playing: false })).toEqual([]);
    expect(mix(10, 0, { bpm: 0 })).toEqual([]);
  });
  it('gives the by-ear challenge only for a tight blend without Sync', () => {
    expect(passes('by-ear', mix(16, 0.01))).toBe(true);
    expect(passes('by-ear', mix(16, 0.01, { synced: true }))).toBe(false);
    expect(passes('by-ear', mix(16, 0.06))).toBe(false);
    expect(passes('by-ear', mix(8, 0.01))).toBe(false);
  });
  it('sees a bass swap only when both sides change', () => {
    expect(
      passes(
        'bass-swap',
        mix(10, 0, {}, (t) => (t < 5 ? [0, -24] : [-24, 0])),
      ),
    ).toBe(true);
    expect(
      passes(
        'bass-swap',
        mix(10, 0, {}, () => [0, -24]),
      ),
    ).toBe(false);
    expect(
      passes(
        'bass-swap',
        mix(10, 0, {}, (t) => (t < 5 ? [0, -24] : [0, 0])),
      ),
    ).toBe(false);
  });
  it('checks phrase and key', () => {
    const good = mix(16, 0, { startedOnPhrase: true });
    expect(passes('on-phrase', [...good, ...good])).toBe(false);
    expect(passes('on-phrase', [...good, ...good, ...good])).toBe(true);
    expect(passes('in-key', good)).toBe(true);
    expect(passes('in-key', mix(16, 0, { key: keyFromCamelot('2B') }))).toBe(false);
    expect(passes('in-key', mix(16, 0, { key: null }))).toBe(false);
  });
});
it('shows the breakdown of a track as less energy than its full section', () => {
  const t = PRACTICE_TRACKS[0]!;
  const e = phraseEnergy(renderTrack(t, 11025), 11025, { bpm: t.bpm, offset: 0 });
  expect(Math.max(...e)).toBe(1);
  expect(Math.min(...e)).toBeLessThan(0.7);
  expect(phraseEnergy(new Float32Array(200000), 11025, { bpm: 120, offset: 0 }).every((x) => x === 0)).toBe(true);
});
