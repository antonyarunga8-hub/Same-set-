import {
  findBeats,
  findKey,
  peaks,
  phraseEnergy,
  PRACTICE_TRACKS,
  renderTrack,
  type Beats,
  type Key,
  type Peaks,
} from '@same-set/core';

export interface Analysis {
  beats: Beats;
  key: (Key & { confidence: number }) | null;
  peaks: Peaks;
  energy: number[];
}
export type Ask = {
  id: number;
  render?: { track: string; rate: number; bars?: number; from?: number; parts?: ('drums' | 'bass' | 'chords')[] };
  mono?: Float32Array;
  rate?: number;
  beats?: Beats;
};
self.onmessage = ({ data: m }: MessageEvent<Ask>) => {
  try {
    if (m.render) {
      const x = renderTrack(
        PRACTICE_TRACKS.find((t) => t.id === m.render!.track)!,
        m.render.rate,
        m.render,
      );
      self.postMessage({ id: m.id, audio: x }, { transfer: [x.buffer] });
      return;
    }
    // Half the samples are plenty for tempo and key, and take half the time.
    const full = m.mono!,
      half = new Float32Array(Math.floor(full.length / 2));
    for (let i = 0; i < half.length; i++) half[i] = (full[2 * i]! + full[2 * i + 1]!) / 2;
    const beats = m.beats ?? findBeats(half, m.rate! / 2);
    const out: Analysis = {
      beats,
      key: findKey(half, m.rate! / 2),
      peaks: peaks(full, m.rate!),
      energy: phraseEnergy(half, m.rate! / 2, beats),
    };
    self.postMessage({ id: m.id, analysis: out });
  } catch (e) {
    self.postMessage({ id: m.id, error: String(e) });
  }
};
