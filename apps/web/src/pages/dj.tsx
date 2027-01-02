import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Link } from 'react-router';
import {
  CHALLENGES,
  CLEAR_PULSE,
  beatGap,
  camelot,
  harmonicMoves,
  keyName,
  PRACTICE_TRACKS,
  reviewMix,
} from '@same-set/core';
import { fileBlob, post, save, useGet, useRefresh } from '../lib';
import { Button, Check, Empty, Field, Head, Modal, Panel, Select, useAction, useToast } from '../ui';
import { advice, Studio, type Band, type Deck } from '../dj/engine';
import { tape } from '../dj/tape';

const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
const useLive = (s: Studio) => useSyncExternalStore(s.on, () => s.version);
function useFrame(f: () => void) {
  const r = useRef(f);
  r.current = f;
  useEffect(() => {
    let id = 0;
    const go = () => {
      r.current();
      id = requestAnimationFrame(go);
    };
    go();
    return () => cancelAnimationFrame(id);
  }, []);
}
function Slide({
  label,
  value,
  min,
  max,
  step = 0.01,
  show,
  on,
  home,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  show: string;
  on: (v: number) => void;
  home: number;
}) {
  return (
    <label className="block">
      <span className="flex justify-between gap-2 text-[0.95rem]">
        <span className="text-dim">{label}</span>
        <span className="tabular-nums">{show}</span>
      </span>
      <input
        type="range"
        className="slide w-full"
        aria-label={label}
        aria-valuetext={show}
        value={value}
        {...{ min, max, step }}
        onChange={(e) => on(Number(e.target.value))}
        onDoubleClick={() => on(home)}
        title="Double-click to reset"
      />
    </label>
  );
}
const ink = () => {
  const c = getComputedStyle(document.documentElement);
  return (k: string) => c.getPropertyValue(k).trim();
};
function fit(c: HTMLCanvasElement) {
  const d = Math.min(2, devicePixelRatio || 1),
    w = Math.round(c.clientWidth * d),
    h = Math.round(c.clientHeight * d);
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  return { g: c.getContext('2d')!, w, h, d };
}
const SPAN = 8;
/** Drawn from the samples themselves: the pale shape is everything, the strong shape is the bass. */
function Waves({ d }: { d: Deck }) {
  const near = useRef<HTMLCanvasElement>(null),
    whole = useRef<HTMLCanvasElement>(null),
    time = useRef<HTMLSpanElement>(null),
    beat = useRef<HTMLSpanElement>(null);
  useFrame(() => {
    if (!near.current || !whole.current || !d.track) return;
    const v = ink(),
      t = d.t,
      { peaks: p, beats: b, energy } = d.track.a,
      len = 60 / b.bpm;
    time.current!.textContent = `${clock(t)} of ${clock(d.track.seconds)}`;
    const n = Math.floor(d.beatAt(t) + 0.02);
    beat.current!.textContent = n < 0 ? '' : `Beat ${(n % 16) + 1} of 16`;
    {
      const { g, w, h, d: px } = fit(near.current);
      g.clearRect(0, 0, w, h);
      const x = (s: number) => ((s - t) / SPAN + 0.5) * w;
      if (d.loop) {
        g.fillStyle = v('--raise');
        g.fillRect(x(d.loop.from), 0, x(d.loop.to) - x(d.loop.from), h);
      }
      for (const [a, c, al] of [[p.all, v('--blue'), 0.4] as const, [p.low, v('--blue'), 1] as const]) {
        g.fillStyle = c;
        g.globalAlpha = al;
        for (let i = 0; i < w; i += px) {
          const y = a[Math.floor((t + (i / w - 0.5) * SPAN) * p.perSecond)] ?? 0;
          if (y) g.fillRect(i, (h * (1 - y * 0.9)) / 2, px, Math.max(1, h * y * 0.9));
        }
      }
      g.globalAlpha = 1;
      const from = Math.max(0, Math.ceil((t - SPAN / 2 - b.offset) / len)),
        to = Math.min((d.track.seconds - b.offset) / len, (t + SPAN / 2 - b.offset) / len);
      for (let i = from; i <= to; i++) {
        const bar = i % 4 === 0,
          ph = i % 16 === 0;
        g.fillStyle = ph ? v('--lamp') : v('--dim');
        const q = bar ? h : h * 0.22;
        g.globalAlpha = ph ? 1 : bar ? 0.55 : 0.45;
        g.fillRect(x(b.offset + i * len) - px / 2, h - q, ph ? 2 * px : px, q);
      }
      g.globalAlpha = 1;
      d.hot.forEach((c, i) => {
        if (c === null || Math.abs(c - t) > SPAN / 2) return;
        g.fillStyle = v('--ink');
        g.fillRect(x(c), 0, 2 * px, h);
        g.font = `600 ${13 * px}px sans-serif`;
        g.fillText(String(i + 1), x(c) + 5 * px, 13 * px);
      });
      g.fillStyle = v('--ink');
      g.fillRect(w / 2 - px, 0, 2 * px, h);
    }
    {
      const { g, w, h, d: px } = fit(whole.current);
      g.clearRect(0, 0, w, h);
      const H = h * 0.78,
        per = p.all.length / w;
      g.fillStyle = v('--blue');
      for (let i = 0; i < w; i += px) {
        let m = 0;
        for (let j = Math.floor(i * per); j < (i + px) * per; j++) m = Math.max(m, p.all[j] ?? 0);
        g.globalAlpha = i / w < t / d.track.seconds ? 0.35 : 0.9;
        g.fillRect(i, (H * (1 - m * 0.95)) / 2, px, Math.max(1, H * m * 0.95));
      }
      const pw = ((16 * len) / d.track.seconds) * w;
      energy.forEach((e, i) => {
        g.globalAlpha = 1;
        g.fillStyle = v('--dim');
        g.fillRect(
          (b.offset / d.track!.seconds) * w + i * pw,
          h - (h - H) * e * 0.85,
          Math.max(1, pw - 2 * px),
          (h - H) * e * 0.85,
        );
      });
      g.fillStyle = v('--ink');
      for (const c of d.hot) if (c !== null) g.fillRect((c / d.track.seconds) * w, 0, 2 * px, H * 0.3);
      g.fillRect((t / d.track.seconds) * w - px, 0, 2 * px, H);
    }
  });
  const go = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    d.seek(((e.clientX - r.left) / r.width) * d.track!.seconds);
  };
  return (
    <div>
      <canvas
        ref={near}
        className="h-24 w-full rounded-xl bg-bg"
        role="img"
        aria-label={`Waveform of ${d.track!.title} around the playhead, with beat and phrase lines`}
      />
      <canvas
        ref={whole}
        className="mt-1.5 h-12 w-full cursor-pointer rounded-lg bg-bg"
        role="slider"
        tabIndex={0}
        aria-label={`Position in ${d.track!.title}`}
        aria-valuemin={0}
        aria-valuemax={Math.round(d.track!.seconds)}
        aria-valuenow={Math.round(d.t)}
        aria-valuetext={clock(d.t)}
        onPointerDown={go}
        onKeyDown={(e) => {
          const n = { ArrowRight: 4, ArrowLeft: -4, PageUp: 16, PageDown: -16 }[e.key];
          if (n) {
            e.preventDefault();
            d.jump(n);
          }
        }}
      />
      <div className="mt-1 flex justify-between text-[0.95rem] tabular-nums text-dim">
        <span ref={time} data-testid={`time-${d.name}`} />
        <span ref={beat} />
      </div>
    </div>
  );
}
function Picker({ d, close }: { d: Deck; close: () => void }) {
  const q = useGet('/sounds');
  const pick = (f: () => Promise<unknown>) => {
    close();
    void f();
  };
  const own =
    q.data?.sounds.filter((s: any) => ['track', 'loop', 'stem', 'acapella'].includes(s.kind) && s.open && s.fileId) ??
    [];
  return (
    <Modal title={`Load deck ${d.name}`} close={close}>
      <h3>Practice tracks</h3>
      <ul className="mb-6 mt-2 border-b border-line">
        {PRACTICE_TRACKS.map((t) => (
          <li key={t.id} className="flex items-center justify-between gap-3 border-t border-line py-3">
            <span>
              <span className="font-semibold">{t.title}</span>
              <span className="block text-dim">
                {t.genre}, {t.bpm} BPM, {camelot(t.key)}
              </span>
            </span>
            <Button onClick={() => pick(() => d.s.practice(d, t.id))}>Load</Button>
          </li>
        ))}
      </ul>
      {own.length > 0 && (
        <>
          <h3>Sound library</h3>
          <ul className="mb-6 mt-2 border-b border-line">
            {own.map((s: any) => (
              <li key={s.id} className="flex items-center justify-between gap-3 border-t border-line py-3">
                <span>
                  <span className="font-semibold">{s.title}</span>
                  <span className="block text-dim">{s.credit || s.genre}</span>
                </span>
                <Button
                  onClick={() =>
                    pick(() => d.load(s.title, s.credit, async () => d.s.decode(await fileBlob(s.fileId))))
                  }
                >
                  Load
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
      <Field
        label="A file from this device"
        help="It stays on your device and is never uploaded. Use music you own or may use."
      >
        {(id) => (
          <input
            id={id}
            type="file"
            accept="audio/*"
            className="field"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) pick(() => d.load(f.name.replace(/\.\w+$/, ''), 'From your device', () => d.s.decode(f)));
            }}
          />
        )}
      </Field>
    </Modal>
  );
}
const HOTS = [0, 1, 2, 3];
const LOOPS = [1, 2, 4, 8, 16];
const dB = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(0)} dB`;
function DeckPanel({ d, range }: { d: Deck; range: number }) {
  const [pick, set] = useState(false),
    [grid, setGrid] = useState(false);
  const t = d.track,
    lead = d.s.lead(d);
  const sure = t && t.a.beats.confidence >= CLEAR_PULSE;
  return (
    <section className="panel min-w-0 p-4 sm:p-5" aria-label={`Deck ${d.name}`}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate">{t ? t.title : `Deck ${d.name}`}</h2>
          <p className="text-dim">
            {d.loading ? `Reading ${d.loading}` : t ? `Deck ${d.name}. ${t.credit}` : 'Nothing loaded'}
          </p>
        </div>
        <Button onClick={() => set(true)} busy={!!d.loading} aria-label={`Load deck ${d.name}`}>
          Load
        </Button>
      </div>
      {d.error && (
        <p role="alert" className="mb-3 text-bad">
          {d.error}
        </p>
      )}
      {t ? (
        <>
          <Waves d={d} />
          <dl className="my-4 grid grid-cols-3 gap-3">
            <div>
              <dt className="text-dim">BPM</dt>
              <dd className="show text-2xl tabular-nums" data-testid={`bpm-${d.name}`}>
                {d.bpm.toFixed(1)}
              </dd>
            </div>
            <div>
              <dt className="text-dim">Key</dt>
              <dd className="show text-2xl">{d.key ? camelot(d.key) : '?'}</dd>
            </div>
            <div>
              <dt className="text-dim">{lead ? `Against deck ${lead.name}` : 'Other deck'}</dt>
              <dd className="pt-1">
                {lead?.key && d.key
                  ? harmonicMoves(camelot(lead.key)).includes(camelot(d.key))
                    ? 'Keys fit'
                    : 'Keys may clash'
                  : 'Nothing playing'}
              </dd>
            </div>
          </dl>
          {!t.known && (
            <p className={`mb-3 text-[0.95rem] ${sure ? 'text-dim' : 'text-bad'}`}>
              {sure
                ? 'Tempo and key are estimates from the sound. Check them by ear.'
                : 'No clear beat was found. Set the grid by hand.'}
            </p>
          )}
          <div className="grid grid-cols-3 gap-2">
            <Button
              kind="main"
              onClick={() => (d.playing ? d.pause() : d.play())}
              aria-label={`${d.playing ? 'Pause' : 'Play'} deck ${d.name}`}
            >
              {d.playing ? 'Pause' : 'Play'}
            </Button>
            <Button
              aria-label={`${d.playing ? 'To cue' : 'Set cue'} on deck ${d.name}`}
              title="Playing: go back to the cue. Stopped: set the cue here."
              onClick={() => {
                if (d.playing) {
                  d.pause();
                  d.seek(d.cue);
                } else d.cue = d.t;
                d.s.say();
              }}
            >
              {d.playing ? 'To cue' : 'Set cue'}
            </Button>
            <Button onClick={() => d.sync()} disabled={!lead} aria-label={`Sync deck ${d.name}`}>
              Sync
            </Button>
            <Button
              onClick={() => d.play(true)}
              disabled={!lead || d.playing}
              className="col-span-3"
              title="Starts when the other track reaches its next 16-beat phrase"
            >
              Start on the next phrase
            </Button>
          </div>
          <div className="mt-4">
            <Slide
              label={`Deck ${d.name} speed`}
              value={d.rate}
              min={1 - range}
              max={1 + range}
              step={0.0005}
              home={1}
              show={`${d.rate >= 1 ? '+' : ''}${((d.rate - 1) * 100).toFixed(2)}%`}
              on={(v) => d.setRate(v)}
            />
            <div className="grid grid-cols-2 gap-2">
              <Button onClick={() => d.nudge(-10)}>Nudge back</Button>
              <Button onClick={() => d.nudge(10)}>Nudge on</Button>
            </div>
          </div>
          <fieldset className="mt-4">
            <legend className="mb-1.5 text-[0.95rem] text-dim">Hot cues. Press to set, press again to jump.</legend>
            <div className="grid grid-cols-4 gap-2">
              {HOTS.map((i) => (
                <span key={i} className="grid gap-1">
                  <Button
                    aria-label={`Hot cue ${i + 1} on deck ${d.name}${d.hot[i] === null ? '' : `, at ${clock(d.hot[i]!)}`}`}
                    className={`!px-1 tabular-nums ${d.hot[i] === null ? '' : '!border-blue'}`}
                    onClick={() => {
                      if (d.hot[i] === null) d.hot[i] = d.t;
                      else d.seek(d.hot[i]!);
                      d.s.say();
                    }}
                  >
                    {d.hot[i] === null ? i + 1 : clock(d.hot[i]!)}
                  </Button>
                  {d.hot[i] !== null && (
                    <button
                      className="link min-h-8 text-sm"
                      onClick={() => {
                        d.hot[i] = null;
                        d.s.say();
                      }}
                    >
                      Clear {i + 1}
                    </button>
                  )}
                </span>
              ))}
            </div>
          </fieldset>
          <fieldset className="mt-4">
            <legend className="mb-1.5 text-[0.95rem] text-dim">Loop, in beats</legend>
            <div className="grid grid-cols-5 gap-2">
              {LOOPS.map((n) => (
                <Button
                  key={n}
                  aria-pressed={d.loop?.beats === n}
                  className={`!px-1 ${d.loop?.beats === n ? '!border-blue' : ''}`}
                  onClick={() => d.setLoop(d.loop?.beats === n ? 0 : n)}
                >
                  {n}
                </Button>
              ))}
            </div>
          </fieldset>
          <details className="mt-4" open={grid} onToggle={(e) => setGrid(e.currentTarget.open)}>
            <summary className="text-dim">Correct the beat grid and key</summary>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Field label="BPM at normal speed">
                {(id) => (
                  <input
                    id={id}
                    className="field"
                    type="number"
                    min={40}
                    max={220}
                    step={0.01}
                    value={Number(t.a.beats.bpm.toFixed(2))}
                    onChange={(e) =>
                      Number(e.target.value) >= 40 && d.setGrid(Number(e.target.value), t.a.beats.offset)
                    }
                  />
                )}
              </Field>
              <Select
                label="Key"
                value={t.a.key ? camelot(t.a.key) : ''}
                on={(c) => {
                  for (let k = 0; k < 24; k++) {
                    const key = { tonic: k % 12, minor: k > 11, confidence: 1 };
                    if (camelot(key) === c) t.a.key = key;
                  }
                  d.s.say();
                }}
                options={[
                  ['', 'Unknown'],
                  ...Array.from({ length: 24 }, (_, k) => ({ tonic: k % 12, minor: k > 11 })).map(
                    (k) => [camelot(k), `${camelot(k)}, ${keyName(k)}`] as [string, string],
                  ),
                ]}
              />
              <Button onClick={() => d.setGrid(t.a.beats.bpm, d.t)}>Beat one is here</Button>
              <Button onClick={() => d.setGrid(t.a.beats.bpm, t.a.beats.offset + d.beat)}>Move one beat</Button>
              <Button onClick={() => d.setGrid(t.a.beats.bpm / 2, t.a.beats.offset)}>Half speed</Button>
              <Button onClick={() => d.setGrid(t.a.beats.bpm * 2, t.a.beats.offset)}>Double speed</Button>
            </div>
          </details>
        </>
      ) : (
        !d.loading && <p className="py-10 text-center text-dim">Load a practice track or a file of your own.</p>
      )}
      {pick && <Picker d={d} close={() => set(false)} />}
    </section>
  );
}
function Meter({ read, label }: { read: () => number; label: string }) {
  const r = useRef<HTMLElement>(null),
    hold = useRef(0);
  useFrame(() => {
    hold.current = Math.max(read(), hold.current * 0.93);
    const db = 20 * Math.log10(Math.max(hold.current, 1e-5));
    if (r.current) {
      r.current.style.width = `${Math.max(0, Math.min(1, (db + 48) / 48)) * 100}%`;
      r.current.style.background = `var(--${db >= 0 ? 'bad' : db > -3 ? 'lamp' : 'good'})`;
      r.current.dataset.db = db.toFixed(1);
    }
  });
  return (
    <span className="block h-2.5 overflow-hidden rounded-full bg-raise" role="img" aria-label={label}>
      <i ref={r} className="block h-full rounded-full" data-testid={label} />
    </span>
  );
}
const BANDS: [Band, string][] = [
  ['high', 'High'],
  ['mid', 'Mid'],
  ['low', 'Low'],
];
function Channel({ d }: { d: Deck }) {
  const [fx, set] = useState(false);
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 font-semibold">Deck {d.name}</legend>
      <Meter read={() => d.peak} label={`Level of deck ${d.name}`} />
      <div className="mt-2">
        <Slide
          label={`Gain ${d.name}`}
          value={d.gain}
          min={-24}
          max={12}
          step={0.5}
          home={0}
          show={dB(d.gain)}
          on={(v) => d.set('gain', v)}
        />
        {BANDS.map(([b, l]) => (
          <Slide
            key={b}
            label={`${l} ${d.name}`}
            value={d.eq[b]}
            min={-30}
            max={6}
            step={0.5}
            home={0}
            show={dB(d.eq[b])}
            on={(v) => d.set(b, v)}
          />
        ))}
        <Slide
          label={`Filter ${d.name}`}
          value={d.filter}
          min={-1}
          max={1}
          home={0}
          show={Math.abs(d.filter) < 0.01 ? 'Off' : d.filter < 0 ? 'Low pass' : 'High pass'}
          on={(v) => d.set('filter', Math.abs(v) < 0.03 ? 0 : v)}
        />
        <Slide
          label={`Volume ${d.name}`}
          value={d.fader}
          min={0}
          max={1}
          home={0.8}
          show={`${Math.round(d.fader * 100)}%`}
          on={(v) => d.set('fader', v)}
        />
        {fx && (
          <>
            <Slide
              label={`Echo ${d.name}`}
              value={d.echo}
              min={0}
              max={1}
              home={0}
              show={`${Math.round(d.echo * 100)}%`}
              on={(v) => d.set('echo', v)}
            />
            <Slide
              label={`Reverb ${d.name}`}
              value={d.room}
              min={0}
              max={1}
              home={0}
              show={`${Math.round(d.room * 100)}%`}
              on={(v) => d.set('room', v)}
            />
          </>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button
          aria-pressed={d.phones}
          className={`!px-2 ${d.phones ? '!border-blue' : ''}`}
          onClick={() => d.setPhones(!d.phones)}
        >
          Cue {d.name}
        </Button>
        <Button aria-expanded={fx} className="!px-2" onClick={() => set(!fx)}>
          Effects
        </Button>
      </div>
    </fieldset>
  );
}
/** How far apart the beats are. It is a measurement, so a learner can check what their ears tell them. */
function Phase({ s }: { s: Studio }) {
  const dot = useRef<HTMLElement>(null),
    say = useRef<HTMLParagraphElement>(null);
  useFrame(() => {
    const [a, b] = s.decks.filter((d) => d.playing && d.now.bpm);
    const gap = a && b ? -beatGap(a.now, b.now) : null;
    if (!dot.current || !say.current) return;
    dot.current.style.left = `${50 + (gap ?? 0) * 100}%`;
    dot.current.style.opacity = gap === null ? '0.25' : '1';
    const ms = gap === null ? 0 : (gap * 60000) / a!.bpm;
    const text =
      gap === null
        ? 'Play both decks to compare their beats.'
        : Math.abs(ms) < 8
          ? 'Beats together'
          : `Deck ${b!.name} is ${Math.abs(ms).toFixed(0)} ms ${ms > 0 ? 'early' : 'late'}`;
    if (say.current.textContent !== text) say.current.textContent = text;
  });
  return (
    <div>
      <div className="relative h-4 rounded-full bg-raise">
        <i className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-dim" />
        <i ref={dot} className="absolute top-0 size-4 -translate-x-1/2 rounded-full bg-blue" />
      </div>
      <p ref={say} className="mt-1 text-center text-[0.95rem] tabular-nums" data-testid="phase" />
    </div>
  );
}
function Clip({ s }: { s: Studio }) {
  const r = useRef<HTMLParagraphElement>(null);
  useFrame(() => {
    if (r.current) r.current.hidden = s.ctx.currentTime - s.clippedAt > 1.5;
  });
  return (
    <p ref={r} hidden role="alert" className="mt-1 font-semibold text-bad">
      Clipping. Turn the gains or the main volume down.
    </p>
  );
}
type Done = {
  seconds: number;
  tracks: string[];
  score: number | null;
  notes: string[];
  challenge: string;
  challengePassed: boolean;
};
function Booth({ s }: { s: Studio }) {
  useLive(s);
  const toast = useToast();
  const r = useRefresh();
  const [challenge, setChallenge] = useState(''),
    [range, setRange] = useState('0.08'),
    [rec, setRec] = useState<{ url: string; blob: Blob; seconds: number } | null>(null),
    [done, setDone] = useState<Done | null>(null);
  useEffect(() => () => void (rec && URL.revokeObjectURL(rec.url)), [rec]);
  useEffect(() => {
    const KEYS: Record<string, [number, (d: Deck) => void]> = {};
    const toggle = (d: Deck) => (d.playing ? d.pause() : d.play()),
      cue = (d: Deck) => (d.pause(), d.seek(d.cue));
    Object.assign(KEYS, {
      q: [0, toggle],
      w: [0, cue],
      e: [0, (d: Deck) => d.sync()],
      a: [0, (d: Deck) => d.nudge(-10)],
      s: [0, (d: Deck) => d.nudge(10)],
      p: [1, toggle],
      o: [1, cue],
      i: [1, (d: Deck) => d.sync()],
      k: [1, (d: Deck) => d.nudge(-10)],
      l: [1, (d: Deck) => d.nudge(10)],
    });
    const on = (e: KeyboardEvent) => {
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        (e.target as HTMLElement).closest('input:not([type=range]),select,textarea,dialog,[role=dialog]')
      )
        return;
      const k = KEYS[e.key.toLowerCase()];
      if (k && s.decks[k[0]]?.track) k[1](s.decks[k[0]]!);
    };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, [s]);
  const end = useAction(
    async () => {
      const x = s.finish();
      const v = reviewMix(x.blends),
        c = CHALLENGES.find((y) => y.id === challenge);
      const body: Done = {
        seconds: Math.max(1, x.seconds),
        tracks: x.tracks.slice(0, 60),
        ...v,
        notes: v.notes.slice(0, 40),
        challenge,
        challengePassed: !!c?.pass(x.blends),
      };
      setDone(body);
      await post('/academy/sessions', { ...body, recorded: !!rec });
    },
    { then: () => r('/academy') },
  );
  const main = s.lead(),
    next = s.decks.find((d) => d !== main && d.track);
  const tips = main && next ? advice(main, next) : [];
  const [A, B, ...rest] = s.decks as [Deck, Deck, ...Deck[]];
  return (
    <>
      <div className="grid gap-5 xl:grid-cols-2">
        <DeckPanel d={A} range={Number(range)} />
        <DeckPanel d={B} range={Number(range)} />
        {rest.map((d) => (
          <DeckPanel key={d.name} d={d} range={Number(range)} />
        ))}
      </div>
      <Panel title="Mixer" className="mt-5">
        <div className={`grid grid-cols-2 gap-x-6 gap-y-7 ${s.decks.length > 2 ? 'lg:grid-cols-4' : ''}`}>
          {s.decks.map((d) => (
            <Channel key={d.name} d={d} />
          ))}
        </div>
        <div className="mx-auto mt-7 max-w-xl space-y-4">
          <Slide
            label="Crossfader"
            value={s.cross}
            min={-1}
            max={1}
            home={0}
            show={
              Math.abs(s.cross) < 0.02
                ? 'Middle'
                : `${Math.round(Math.abs(s.cross) * 100)}% to ${s.cross < 0 ? 'A' : 'B'}`
            }
            on={(v) => s.setCross(v)}
          />
          <Phase s={s} />
          <Slide
            label="Main volume"
            value={s.volume}
            min={0}
            max={1.2}
            home={0.8}
            show={`${Math.round(s.volume * 100)}%`}
            on={(v) => s.setVolume(v)}
          />
          <Meter read={() => s.peak} label="Main level" />
          <Clip s={s} />
          <Check
            label="Practise with headphones"
            help="Left ear: decks with Cue on. Right ear: what the room hears. Plain stereo headphones are enough."
            value={s.phones}
            on={(v) => s.setPhones(v)}
          />
        </div>
      </Panel>
      {tips.length > 0 && (
        <Panel title={`Ideas for bringing in deck ${next!.name}`} className="mt-5">
          <ul className="list-disc space-y-1.5 pl-5">
            {tips.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          <p className="mt-3 text-[0.95rem] text-dim">
            Worked out from the tempo, key and energy above. Your ears decide.
          </p>
        </Panel>
      )}
      <Panel title="Practice session" className="mt-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <Select
            label="Challenge"
            value={challenge}
            on={setChallenge}
            options={[['', 'Free practice'], ...CHALLENGES.map((c) => [c.id, c.title] as [string, string])]}
            help={CHALLENGES.find((c) => c.id === challenge)?.text ?? 'Mix as you like. You still get a review.'}
          />
          <Select
            label="Speed range"
            value={range}
            on={setRange}
            options={[
              ['0.08', '8%'],
              ['0.16', '16%'],
              ['0.5', '50%'],
            ]}
          />
        </div>
        <div className="mt-5 flex flex-wrap gap-3">
          {s.recordingSince ? (
            <Button
              kind="bad"
              onClick={() =>
                void s.stopRecording().then((x) => {
                  tape.last = x;
                  setRec({ ...x, url: URL.createObjectURL(x.blob) });
                })
              }
            >
              Stop recording
            </Button>
          ) : (
            <Button
              onClick={() => {
                try {
                  s.record();
                } catch (e) {
                  toast((e as Error).message, true);
                }
              }}
            >
              Record the mix
            </Button>
          )}
          <Button kind="main" disabled={!s.startedAt} busy={end.isPending} onClick={() => end.mutate()}>
            End and review
          </Button>
          {s.decks.length < 4 && (
            <Button
              onClick={() => {
                s.addDeck();
                s.say();
              }}
            >
              Add deck {'ABCD'[s.decks.length]}
            </Button>
          )}
        </div>
        {!!s.recordingSince && (
          <p role="status" className="mt-3 font-semibold text-bad">
            Recording
          </p>
        )}
        {rec && (
          <div className="mt-5">
            <h3>Your recording, {clock(rec.seconds)}</h3>
            <audio controls src={rec.url} className="my-3 w-full" />
            <div className="flex flex-wrap items-center gap-3">
              <Button
                onClick={() =>
                  void save(
                    rec.blob,
                    `same-set-mix.${rec.blob.type.includes('mp4') ? 'm4a' : rec.blob.type.includes('ogg') ? 'ogg' : 'webm'}`,
                  )
                }
              >
                Save to this device
              </Button>
              <span className="text-dim">
                It is only in this tab. You can also hand it in from a course checkpoint.
              </span>
            </div>
          </div>
        )}
      </Panel>
      <details className="mt-5">
        <summary>Keyboard controls</summary>
        <p className="mt-2 text-dim">
          Deck A: Q play, W cue, E sync, A and S nudge. Deck B: P play, O cue, I sync, K and L nudge. Every slider also
          works with the arrow keys.
        </p>
      </details>
      {done && (
        <Modal title="Session review" close={() => setDone(null)}>
          <p className="show text-4xl tabular-nums" data-testid="score">
            {done.score === null ? 'Not scored' : `${done.score} of 100`}
          </p>
          <p className="mt-1 text-dim">{clock(done.seconds)} of practice</p>
          {done.challenge && (
            <p className={`mt-4 font-semibold ${done.challengePassed ? 'text-good' : ''}`}>
              {CHALLENGES.find((c) => c.id === done.challenge)!.title}: {done.challengePassed ? 'done' : 'not yet'}
            </p>
          )}
          <ul className="mt-4 list-disc space-y-2 pl-5">
            {done.notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
          <p className="mt-5 text-dim">
            This measures timing, tempo, phrasing and level four times a second. It cannot judge taste or track choice.
          </p>
          <div className="mt-6 flex justify-end">
            <Button kind="main" onClick={() => setDone(null)}>
              Keep practising
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
export function DjStudio() {
  const [s, set] = useState<Studio | null>(null);
  const open = useAction(() => Studio.open(), { then: (x) => set(x as Studio) });
  useEffect(() => () => s?.close(), [s]);
  return (
    <>
      <Head
        title="DJ Studio"
        intro="Two to four decks and a mixer that run in your browser on real audio."
        help="dj-studio"
      >
        <Link className="btn btn-side" to="/app/academy">
          Academy
        </Link>
      </Head>
      {s ? (
        <Booth s={s} />
      ) : (
        <Empty
          title="Ready when you are"
          action={
            <Button kind="main" busy={open.isPending} onClick={() => open.mutate()}>
              Open the studio
            </Button>
          }
        >
          Keep the volume low at first. Headphones help. Nothing you load or record leaves this device unless you hand
          it in.
        </Empty>
      )}
    </>
  );
}
