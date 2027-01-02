import {
  CLEAR_PULSE,
  harmonicMoves,
  camelot,
  MixLog,
  PRACTICE_TRACKS,
  shiftKey,
  type DeckNow,
  type Key,
} from '@same-set/core';
import type { Analysis, Ask } from './analyse.worker';

let worker: Worker | undefined,
  asked = 0;
const waits = new Map<number, (m: any) => void>();
function ask(m: Omit<Ask, 'id'>, transfer: Transferable[] = []): Promise<any> {
  worker ??= new Worker(new URL('./analyse.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }) => {
    waits.get(data.id)?.(data);
    waits.delete(data.id);
  };
  const id = ++asked;
  return new Promise((ok, no) => {
    waits.set(id, (d) => (d.error ? no(new Error(d.error)) : ok(d)));
    worker!.postMessage({ ...m, id }, transfer);
  });
}
export const renderPractice = async (
  track: string,
  rate: number,
  o: { bars?: number; from?: number; parts?: ('drums' | 'bass' | 'chords')[] } = {},
): Promise<Float32Array> => (await ask({ render: { track, rate, ...o } })).audio;

export interface Track {
  title: string;
  credit: string;
  seconds: number;
  a: Analysis;
  /** True when the tempo is a known fact, as for our own practice tracks. */
  known: boolean;
}
const db = (x: number) => 10 ** (x / 20);
export const EQ = { low: 200, mid: 1000, high: 4500 } as const;
export type Band = keyof typeof EQ;

export class Deck {
  track: Track | null = null;
  loading = '';
  error = '';
  playing = false;
  rate = 1;
  loop: { from: number; to: number; beats: number } | null = null;
  cue = 0;
  hot: (number | null)[] = [null, null, null, null];
  gain = 0;
  eq: Record<Band, number> = { low: 0, mid: 0, high: 0 };
  filter = 0;
  fader = 0.8;
  phones = false;
  echo = 0;
  room = 0;
  synced = false;
  peak = 0;
  startedAt = 0;
  onPhrase = false;
  /** A start that is waiting for the next phrase. */
  waiting = 0;
  private said = { t: 0, at: 0 };
  readonly n: {
    src: AudioWorkletNode;
    trim: GainNode;
    meter: AudioWorkletNode;
    bands: Record<Band, BiquadFilterNode>;
    lp: BiquadFilterNode;
    hp: BiquadFilterNode;
    fader: GainNode;
    side: GainNode;
    cue: GainNode;
    echo: GainNode;
    room: GainNode;
  };
  constructor(
    readonly s: Studio,
    readonly name: string,
    readonly side: 'left' | 'right',
  ) {
    const c = s.ctx,
      f = (type: BiquadFilterType, frequency: number) => new BiquadFilterNode(c, { type, frequency, Q: 0.7 });
    this.n = {
      src: new AudioWorkletNode(c, 'deck', { numberOfInputs: 0, outputChannelCount: [2] }),
      trim: new GainNode(c),
      meter: new AudioWorkletNode(c, 'meter', { outputChannelCount: [2] }),
      bands: { low: f('lowshelf', EQ.low), mid: f('peaking', EQ.mid), high: f('highshelf', EQ.high) },
      lp: f('lowpass', 20000),
      hp: f('highpass', 10),
      fader: new GainNode(c, { gain: this.fader }),
      side: new GainNode(c),
      cue: new GainNode(c, { gain: 0 }),
      echo: new GainNode(c, { gain: 0 }),
      room: new GainNode(c, { gain: 0 }),
    };
    const { src, trim, bands, lp, hp, meter, fader, side: x, cue, echo, room } = this.n;
    src
      .connect(trim)
      .connect(bands.low)
      .connect(bands.mid)
      .connect(bands.high)
      .connect(lp)
      .connect(hp)
      .connect(meter)
      .connect(fader)
      .connect(x)
      .connect(s.master);
    meter.connect(cue).connect(s.cueBus);
    x.connect(echo).connect(s.echoIn);
    x.connect(room).connect(s.roomIn);
    meter.port.onmessage = ({ data }) => (this.peak = data);
    src.port.onmessage = ({ data }) => {
      if (data.ended) {
        this.playing = false;
        this.waiting = 0;
      } else this.said = data;
    };
  }
  /** Where the needle is now, in seconds of the track. */
  get t() {
    const go = this.playing
      ? Math.max(0, this.s.ctx.currentTime - Math.max(this.said.at, this.waiting)) * this.rate
      : 0;
    let t = this.said.t + go;
    if (this.loop && t >= this.loop.to && this.said.t < this.loop.to) t -= this.loop.to - this.loop.from;
    return Math.min(t, this.track?.seconds ?? 0);
  }
  get bpm() {
    return (this.track?.a.beats.bpm ?? 0) * this.rate;
  }
  get key(): Key | null {
    return this.track?.a.key ? shiftKey(this.track.a.key, this.rate) : null;
  }
  get beat() {
    return 60 / (this.track?.a.beats.bpm ?? 120);
  }
  /** Beats since the first beat of the grid. */
  beatAt(t = this.t) {
    return (t - (this.track?.a.beats.offset ?? 0)) / this.beat;
  }
  private send(m: object, tr: Transferable[] = []) {
    this.n.src.port.postMessage(m, tr);
  }
  async load(
    title: string,
    credit: string,
    get: () => Promise<{ ch: Float32Array<ArrayBuffer>[]; rate: number; facts?: { bpm: number; key: Key } }>,
  ) {
    this.pause();
    this.loading = title;
    this.error = '';
    this.s.say();
    try {
      const { ch, rate, facts } = await get();
      if (ch[0]!.length / rate > 900) throw new Error('Tracks can be up to 15 minutes long.');
      const mono = new Float32Array(ch[0]!.length);
      for (const x of ch) for (let i = 0; i < mono.length; i++) mono[i]! += x[i]! / ch.length;
      const seconds = mono.length / rate;
      const a: Analysis = (
        await ask({ mono, rate, beats: facts && { bpm: facts.bpm, offset: 0, confidence: 1 } }, [mono.buffer])
      ).analysis;
      if (facts) a.key = { ...facts.key, confidence: 1 };
      this.send(
        { load: ch, rate },
        ch.map((x) => x.buffer),
      );
      Object.assign(this, {
        track: { title, credit, seconds, a, known: !!facts },
        loop: null,
        hot: [null, null, null, null],
        synced: false,
        said: { t: 0, at: 0 },
      });
      this.cue = a.beats.offset;
      this.setRate(1);
      this.seek(this.cue);
      this.s.log(title);
    } catch (e) {
      this.error = (e as Error).message;
    }
    this.loading = '';
    this.s.say();
  }
  play(onPhrase = false) {
    if (!this.track || this.playing) return;
    void this.s.ctx.resume();
    const o = this.s.lead(this);
    const now = this.s.ctx.currentTime + 0.01;
    let at = now;
    if (onPhrase && o) {
      const left = 16 - (((o.beatAt() % 16) + 16) % 16);
      at = this.s.ctx.currentTime + (left * 60) / o.bpm;
    }
    // Both tracks must be near beat one of a 16-beat phrase at the moment this one starts.
    const near = (b: number) => Math.abs(b / 16 - Math.round(b / 16)) * 16 < 0.5;
    this.onPhrase = !!o && near(o.beatAt() + ((at - this.s.ctx.currentTime) * o.bpm) / 60) && near(this.beatAt());
    this.startedAt = at;
    this.waiting = at;
    this.playing = true;
    this.send({ play: true, at });
    this.s.began();
    this.s.say();
  }
  pause() {
    if (!this.playing) return;
    this.said = { t: this.t, at: this.s.ctx.currentTime };
    this.playing = false;
    this.waiting = 0;
    this.send({ play: false });
    this.s.say();
  }
  seek(t: number) {
    const to = Math.max(0, Math.min(t, (this.track?.seconds ?? 0) - 0.05));
    if (this.loop && (to < this.loop.from || to >= this.loop.to)) this.setLoop(0);
    this.send({ seek: to });
    this.said = { t: to, at: this.s.ctx.currentTime };
    this.s.say();
  }
  jump(beats: number) {
    this.seek(this.t + beats * this.beat);
  }
  nudge(ms: number) {
    this.send({ nudge: (ms / 1000) * this.rate });
    this.said = { t: this.t + (ms / 1000) * this.rate, at: this.s.ctx.currentTime };
  }
  setRate(r: number, synced = false) {
    this.said = { t: this.t, at: this.s.ctx.currentTime };
    this.rate = Math.max(0.5, Math.min(2, r));
    this.synced = synced;
    this.send({ rate: this.rate });
    this.s.say();
  }
  /** A loop of some beats from the last beat line. Zero lets go. */
  setLoop(beats: number) {
    if (!beats || !this.track) this.loop = null;
    else {
      const from = this.loop
        ? this.loop.from
        : this.track.a.beats.offset + Math.floor(this.beatAt() + 0.05) * this.beat;
      this.loop = { from, to: Math.min(this.track.seconds, from + beats * this.beat), beats };
      if (this.t >= this.loop.to) this.send({ seek: from + ((this.t - from) % (beats * this.beat)) });
    }
    this.send({ loop: this.loop && [this.loop.from, this.loop.to] });
    this.s.say();
  }
  /** Matches the tempo of the deck that is playing, then lines up the beats. */
  sync() {
    const o = this.s.lead(this);
    if (!o || !this.track) return false;
    const own = this.track.a.beats.bpm;
    const rate = [0.5, 1, 2]
      .map((m) => (o.bpm * m) / own)
      .sort((a, b) => Math.abs(Math.log(a)) - Math.abs(Math.log(b)))[0]!;
    this.setRate(rate, true);
    if (this.playing) {
      const d = o.beatAt() - this.beatAt();
      const gap = d - Math.round(d);
      this.send({ nudge: gap * this.beat });
      this.said = { t: this.t + gap * this.beat, at: this.s.ctx.currentTime };
    }
    return true;
  }
  setGrid(bpm: number, offset: number) {
    if (!this.track) return;
    this.track.a.beats = {
      bpm: Math.max(40, Math.min(220, bpm)),
      offset: ((offset % (60 / bpm)) + 60 / bpm) % (60 / bpm),
      confidence: 1,
    };
    this.s.say();
  }
  set(k: 'gain' | 'filter' | 'fader' | 'echo' | 'room' | Band, v: number) {
    const at = this.s.ctx.currentTime,
      go = (p: AudioParam, x: number) => p.setTargetAtTime(x, at, 0.012);
    if (k in EQ) {
      this.eq[k as Band] = v;
      go(this.n.bands[k as Band].gain, v);
    } else {
      this[k as 'gain'] = v;
      if (k === 'gain') go(this.n.trim.gain, db(v));
      if (k === 'fader') go(this.n.fader.gain, v * v);
      if (k === 'echo') go(this.n.echo.gain, v);
      if (k === 'room') go(this.n.room.gain, v);
      if (k === 'filter') {
        go(this.n.lp.frequency, v < 0 ? 20000 * (200 / 20000) ** -v : 20000);
        go(this.n.hp.frequency, v > 0 ? 10 * (6000 / 10) ** v : 10);
      }
    }
    this.s.say();
  }
  setPhones(on: boolean) {
    this.phones = on;
    this.n.cue.gain.setTargetAtTime(on ? 1 : 0, this.s.ctx.currentTime, 0.01);
    this.s.say();
  }
  get now(): DeckNow {
    return {
      playing: this.playing && this.s.ctx.currentTime >= this.waiting,
      level: this.fader * this.fader * this.s.sideGain(this.side),
      t: this.t,
      bpm: this.track && this.track.a.beats.confidence >= CLEAR_PULSE ? this.track.a.beats.bpm : 0,
      offset: this.track?.a.beats.offset ?? 0,
      rate: this.rate,
      key: this.track?.a.key ?? null,
      startedAt: this.startedAt,
      startedOnPhrase: this.onPhrase,
      synced: this.synced,
      low: this.eq.low,
    };
  }
}

export class Studio {
  readonly master: GainNode;
  readonly cueBus: GainNode;
  readonly echoIn: GainNode;
  readonly roomIn: GainNode;
  private delay: DelayNode;
  private out: AudioWorkletNode;
  private direct: GainNode;
  private split: GainNode;
  private tape: MediaStreamAudioDestinationNode;
  private rec?: MediaRecorder;
  decks: Deck[] = [];
  cross = 0;
  volume = 0.8;
  phones = false;
  peak = 0;
  clippedAt = -9;
  recordingSince = 0;
  mix = new MixLog();
  startedAt = 0;
  tracks: string[] = [];
  private subs = new Set<() => void>();
  private timer: ReturnType<typeof setInterval>;
  version = 0;
  static async open(): Promise<Studio> {
    if (!('AudioWorkletNode' in window))
      throw new Error('This browser cannot run the studio. Use a current Chrome, Edge, Firefox or Safari.');
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    await ctx.audioWorklet.addModule('/deck.worklet.js');
    return new Studio(ctx);
  }
  private constructor(readonly ctx: AudioContext) {
    const c = ctx;
    this.master = new GainNode(c, { gain: this.volume });
    this.cueBus = new GainNode(c);
    this.echoIn = new GainNode(c);
    this.roomIn = new GainNode(c);
    this.delay = new DelayNode(c, { maxDelayTime: 2, delayTime: 0.375 });
    const back = new GainNode(c, { gain: 0.45 });
    this.echoIn.connect(this.delay).connect(back).connect(this.delay);
    this.delay.connect(this.master);
    const ir = new AudioBuffer({ length: c.sampleRate * 1.8, sampleRate: c.sampleRate, numberOfChannels: 2 });
    for (let k = 0; k < 2; k++) {
      const x = ir.getChannelData(k);
      for (let i = 0; i < x.length; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / x.length) ** 3;
    }
    this.roomIn.connect(new ConvolverNode(c, { buffer: ir })).connect(this.master);
    this.out = new AudioWorkletNode(c, 'meter', { outputChannelCount: [2] });
    this.master.connect(this.out);
    this.out.port.onmessage = ({ data }) => {
      this.peak = data;
      if (data >= 1) this.clippedAt = c.currentTime;
    };
    this.direct = new GainNode(c);
    this.out.connect(this.direct).connect(c.destination);
    // Headphone practice on one output: the cue in the left ear, the room in the right.
    const merge = new ChannelMergerNode(c, { numberOfInputs: 2 });
    const mono = (x: AudioNode, i: number) =>
      x.connect(new GainNode(c, { channelCount: 1, channelCountMode: 'explicit' })).connect(merge, 0, i);
    mono(this.cueBus, 0);
    mono(this.out, 1);
    this.split = new GainNode(c, { gain: 0 });
    merge.connect(this.split).connect(c.destination);
    this.tape = new MediaStreamAudioDestinationNode(c);
    this.out.connect(this.tape);
    this.addDeck();
    this.addDeck();
    this.setCross(0);
    this.timer = setInterval(() => {
      if (this.startedAt)
        this.mix.add(
          c.currentTime - this.startedAt,
          this.decks.map((d) => d.now),
          c.currentTime - this.clippedAt < 0.3,
        );
      const l = this.lead();
      if (l) this.delay.delayTime.setTargetAtTime(Math.min(2, 45 / l.bpm), c.currentTime, 0.05);
    }, 250);
  }
  addDeck() {
    if (this.decks.length < 4)
      this.decks.push(new Deck(this, 'ABCD'[this.decks.length]!, this.decks.length % 2 ? 'right' : 'left'));
    this.setCross(this.cross);
  }
  on = (f: () => void) => {
    this.subs.add(f);
    return () => void this.subs.delete(f);
  };
  say() {
    this.version++;
    this.subs.forEach((f) => f());
  }
  /** The loudest deck that is playing, other than the one asking. */
  lead(not?: Deck): Deck | undefined {
    return this.decks
      .filter((d) => d !== not && d.playing && d.track && this.ctx.currentTime >= d.waiting)
      .sort((a, b) => b.now.level - a.now.level)[0];
  }
  /** Equal power: two tracks at the middle sound as loud as one at the side. */
  sideGain(s: 'left' | 'right') {
    const x = (this.cross + 1) / 2;
    return Math.cos(((s === 'left' ? x : 1 - x) * Math.PI) / 2);
  }
  setCross(x: number) {
    this.cross = x;
    for (const d of this.decks) d.n.side.gain.setTargetAtTime(this.sideGain(d.side), this.ctx.currentTime, 0.008);
    this.say();
  }
  setVolume(v: number) {
    this.volume = v;
    this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.01);
    this.say();
  }
  setPhones(on: boolean) {
    this.phones = on;
    this.direct.gain.setTargetAtTime(on ? 0 : 1, this.ctx.currentTime, 0.01);
    this.split.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.01);
    this.say();
  }
  began() {
    if (!this.startedAt) this.startedAt = this.ctx.currentTime;
  }
  log(title: string) {
    if (!this.tracks.includes(title)) this.tracks.push(title.slice(0, 160));
  }
  record() {
    const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find((t) =>
      window.MediaRecorder?.isTypeSupported(t),
    );
    if (!type) throw new Error('This browser cannot record. Use a current Chrome, Edge, Firefox or Safari.');
    void this.ctx.resume();
    this.rec = new MediaRecorder(this.tape.stream, { mimeType: type, audioBitsPerSecond: 128_000 });
    this.chunks = [];
    this.rec.ondataavailable = (e) => this.chunks.push(e.data);
    this.rec.start(1000);
    this.recordingSince = this.ctx.currentTime;
    this.say();
  }
  stopRecording(): Promise<{ blob: Blob; seconds: number }> {
    const r = this.rec!,
      seconds = this.ctx.currentTime - this.recordingSince;
    return new Promise((ok) => {
      r.onstop = () => ok({ blob: new Blob(this.chunks, { type: r.mimeType.split(';')[0] }), seconds });
      r.stop();
      this.recordingSince = 0;
      this.say();
    });
  }
  private chunks: Blob[] = [];
  /** Ends the practice session and hands back what was measured. */
  finish() {
    const seconds = this.startedAt ? this.ctx.currentTime - this.startedAt : 0;
    this.decks.forEach((d) => d.pause());
    this.mix.close(seconds);
    const r = { seconds: Math.round(seconds), blends: this.mix.blends, tracks: this.tracks };
    this.mix = new MixLog();
    this.startedAt = 0;
    this.tracks = this.decks.flatMap((d) => (d.track ? [d.track.title] : []));
    this.say();
    return r;
  }
  close() {
    clearInterval(this.timer);
    if (this.rec?.state === 'recording') this.rec.stop();
    void this.ctx.close();
  }
  async decode(b: Blob) {
    const a = await this.ctx.decodeAudioData(await b.arrayBuffer()).catch(() => {
      throw new Error('This browser cannot read that file. Try WAV or MP3.');
    });
    return {
      ch: Array.from({ length: Math.min(2, a.numberOfChannels) }, (_, i) => a.getChannelData(i).slice()),
      rate: a.sampleRate,
    };
  }
  practice(d: Deck, id: string) {
    const t = PRACTICE_TRACKS.find((x) => x.id === id)!;
    return d.load(t.title, 'Same Set practice track', async () => ({
      ch: [(await renderPractice(id, this.ctx.sampleRate)) as Float32Array<ArrayBuffer>],
      rate: this.ctx.sampleRate,
      facts: { bpm: t.bpm, key: t.key },
    }));
  }
}
/** Plain advice built only from what was measured on both decks. */
export function advice(from: Deck, to: Deck): string[] {
  if (!from.track || !to.track) return [];
  const out: string[] = [];
  const a = from.bpm,
    b = to.track.a.beats.bpm,
    pct = ((a - b) / b) * 100;
  out.push(
    Math.abs(a - to.bpm) < 0.05
      ? 'The tempos already match.'
      : `Set deck ${to.name} to ${pct > 0 ? '+' : ''}${pct.toFixed(1)}% to match ${a.toFixed(1)} BPM.${Math.abs(pct) > 8 ? ' That is a big change, and you will hear it.' : ''}`,
  );
  if (from.key && to.track.a.key) {
    const x = camelot(from.key),
      y = camelot(shiftKey(to.track.a.key, a / b));
    out.push(
      harmonicMoves(x).includes(y)
        ? `${x} into ${y} is a usual harmonic move.`
        : `${x} into ${y} is not a neighbour on the wheel. Try blending over drums only.`,
    );
  }
  const e = from.track.a.energy,
    at = Math.max(0, Math.floor(from.beatAt() / 16));
  const quiet = e.findIndex((v, i) => i > at && v < 0.75 * Math.max(...e.slice(0, i + 1)));
  if (quiet > 0)
    out.push(
      `Deck ${from.name} drops in energy in ${quiet - at} ${quiet - at === 1 ? 'phrase' : 'phrases'}. That is a good place to start deck ${to.name}.`,
    );
  return out;
}
