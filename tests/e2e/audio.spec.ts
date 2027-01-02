import { expect, test, type Page } from '@playwright/test';

/**
 * The DJ engine against real sound. Each test plays music through the same worklets the studio uses and measures the samples
 * that come out. No account or server is needed.
 */
test.use({ launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } });
declare const T: any;
async function open(page: Page) {
  await page.goto('/verify');
  await page.evaluate(async () => {
    const { Studio } = await import(/* @vite-ignore */ String('/src/dj/engine.ts'));
    const s = await Studio.open();
    await s.ctx.resume();
    // Records any two points in the graph together, sample for sample.
    const hear = (a: AudioNode, b: AudioNode, secs: number) =>
      new Promise<[number[], number[]]>((ok) => {
        const m = new ChannelMergerNode(s.ctx, { numberOfInputs: 2 }),
          p = s.ctx.createScriptProcessor(4096, 2, 1);
        const g = [0, 1].map(() => new GainNode(s.ctx, { channelCount: 1, channelCountMode: 'explicit' }));
        a.connect(g[0]!).connect(m, 0, 0);
        b.connect(g[1]!).connect(m, 0, 1);
        m.connect(p).connect(s.ctx.destination);
        const x: number[] = [],
          y: number[] = [];
        p.onaudioprocess = (e: AudioProcessingEvent) => {
          x.push(...e.inputBuffer.getChannelData(0));
          y.push(...e.inputBuffer.getChannelData(1));
          if (x.length >= secs * s.ctx.sampleRate) {
            p.onaudioprocess = null;
            a.disconnect(g[0]!);
            b.disconnect(g[1]!);
            p.disconnect();
            ok([x, y]);
          }
        };
      });
    const rms = (x: number[]) => Math.sqrt(x.reduce((n, v) => n + v * v, 0) / x.length);
    /** Kick times: where the low band jumps. */
    const kicks = (x: number[]) => {
      const r = s.ctx.sampleRate,
        out: number[] = [];
      let lp = 0,
        env = 0,
        last = -1;
      const k = 1 - Math.exp((-2 * Math.PI * 120) / r);
      const e = x.map((v) => {
        lp += k * (v - lp);
        env = Math.max(Math.abs(lp), env * (1 - 30 / r));
        return env;
      });
      const top = e.reduce((a, b) => Math.max(a, b), 0);
      const h = Math.round(r * 0.01);
      for (let i = h; i < e.length; i++)
        if (e[i]! > 0.5 * top && e[i - h]! < 0.3 * top && i / r - last > 0.2) out.push((last = i / r));
      return out;
    };
    const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
    Object.assign(window, { T: { s, hear, rms, kicks, wait } });
  });
}
test.beforeEach(({ page }) => open(page));

test('a deck plays, pauses, seeks and keeps true time', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const { s, hear, rms, wait } = T;
    const [A, B] = s.decks;
    await s.practice(A, 'harbour-lights');
    const before = rms((await hear(A.n.src, B.n.src, 0.3))[0]);
    A.play();
    await wait(300);
    const t0 = A.t,
      c0 = s.ctx.currentTime;
    const [x] = await hear(A.n.src, B.n.src, 2);
    const drift = A.t - t0 - (s.ctx.currentTime - c0);
    A.seek(40);
    await wait(200);
    const sought = A.t;
    A.pause();
    await wait(200);
    const held = A.t;
    await wait(300);
    return { error: A.error, before, loud: rms(x), drift, sought, still: A.t === held, bpm: A.bpm };
  });
  expect(r.error).toBe('');
  expect(r.before).toBe(0);
  expect(r.loud).toBeGreaterThan(0.05);
  expect(Math.abs(r.drift)).toBeLessThan(0.03);
  expect(r.sought).toBeGreaterThan(40);
  expect(r.sought).toBeLessThan(40.6);
  expect(r.still).toBe(true);
  expect(r.bpm).toBe(122);
});
test('sync lines up the kicks of two different tracks in the sound itself', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const { s, hear, kicks, wait } = T;
    const [A, B] = s.decks;
    await s.practice(A, 'harbour-lights');
    await s.practice(B, 'night-bus');
    A.seek(33);
    B.seek(47.13);
    A.play();
    await wait(200);
    B.play();
    await wait(200);
    B.sync();
    await wait(400);
    const [x, y] = await hear(A.n.src, B.n.src, 6);
    const a = kicks(x),
      b = kicks(y);
    return {
      bpm: [A.bpm, B.bpm],
      n: [a.length, b.length],
      gaps: b.map((t: number) => Math.min(...a.map((u: number) => Math.abs(u - t))) * 1000),
    };
  });
  expect(r.bpm[1]).toBeCloseTo(r.bpm[0]!, 6);
  expect(Math.min(...r.n)).toBeGreaterThan(9);
  const mid = r.gaps.sort((a: number, b: number) => a - b)[Math.floor(r.gaps.length / 2)]!;
  expect(mid).toBeLessThan(6);
});
test('starting on the next phrase lands within a few milliseconds', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const { s, wait } = T;
    const [A, B] = s.decks;
    await s.practice(A, 'harbour-lights');
    await s.practice(B, 'night-bus');
    B.sync();
    A.seek(28);
    A.play();
    await wait(300);
    B.sync();
    B.seek(B.cue);
    B.play(true);
    const armed = B.now.playing;
    while (!B.now.playing) await wait(50);
    await wait(1500);
    const d = A.beatAt() - B.beatAt();
    return { armed, phrase: B.onPhrase, off: (Math.abs(d / 16 - Math.round(d / 16)) * 16 * 60000) / A.bpm };
  });
  expect(r.armed).toBe(false);
  expect(r.phrase).toBe(true);
  expect(r.off).toBeLessThan(12);
});
test('loops, equaliser, filter and crossfader change what is heard', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const { s, hear, rms, wait } = T;
    const [A, B] = s.decks;
    await s.practice(A, 'harbour-lights');
    A.seek(35);
    A.play();
    await wait(200);
    A.setLoop(4);
    await wait(2600);
    const inside = A.t >= A.loop.from - 0.02 && A.t <= A.loop.to + 0.02;
    const length = A.loop.to - A.loop.from;
    const low = async () => {
      const f = new BiquadFilterNode(s.ctx, { type: 'lowpass', frequency: 90 });
      A.n.meter.connect(f);
      await wait(150);
      const v = rms((await hear(f, A.n.meter, 2))[0]);
      A.n.meter.disconnect(f);
      return v;
    };
    const full = await low();
    A.set('low', -30);
    const cut = await low();
    A.set('low', 0);
    A.set('filter', 1);
    const thin = await low();
    A.set('filter', 0);
    await wait(150);
    s.setCross(1);
    await wait(200);
    const away = rms((await hear(A.n.side, B.n.side, 0.5))[0]);
    s.setCross(-1);
    await wait(200);
    const here = rms((await hear(A.n.side, B.n.side, 0.5))[0]);
    return { inside, length, full, cut, thin, away, here };
  });
  expect(r.inside).toBe(true);
  expect(r.length).toBeCloseTo((4 * 60) / 122, 6);
  expect(r.cut).toBeLessThan(r.full * 0.15);
  expect(r.thin).toBeLessThan(r.full * 0.15);
  expect(r.away).toBeLessThan(0.001);
  expect(r.here).toBeGreaterThan(0.03);
});
test('clipping is caught and a recording can be played back', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const { s, wait } = T;
    const [A] = s.decks;
    await s.practice(A, 'harbour-lights');
    A.seek(35);
    s.setCross(-1);
    A.play();
    await wait(1500);
    const clean = s.ctx.currentTime - s.clippedAt > 1;
    s.record();
    await wait(2500);
    const { blob, seconds } = await s.stopRecording();
    const d = await s.decode(blob);
    const peak = d.ch[0].reduce((m: number, v: number) => Math.max(m, Math.abs(v)), 0);
    A.set('gain', 12);
    A.set('fader', 1);
    await wait(1500);
    const clipped = s.ctx.currentTime - s.clippedAt < 1;
    return { clean, clipped, seconds, size: blob.size, type: blob.type, peak, long: d.ch[0].length / d.rate };
  });
  expect(r.clean).toBe(true);
  expect(r.clipped).toBe(true);
  expect(r.size).toBeGreaterThan(5000);
  expect(r.type).toBe('audio/webm');
  expect(r.peak).toBeGreaterThan(0.1);
  expect(Math.abs(r.long - r.seconds)).toBeLessThan(0.5);
});
test('a file with an unknown tempo is analysed, not guessed from its name', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const { s } = T;
    const e = await import(/* @vite-ignore */ String('/src/dj/engine.ts'));
    const x = await e.renderPractice('night-bus', 44100, { bars: 24, from: 16 });
    const [A] = s.decks;
    await A.load('untitled', 'test', async () => ({ ch: [x], rate: 44100 }));
    return { bpm: A.track.a.beats.bpm, known: A.track.known, sure: A.track.a.beats.confidence };
  });
  expect(r.known).toBe(false);
  expect(Math.abs(r.bpm - 124)).toBeLessThan(0.3);
});
test('the mix log scores a tight synced blend above a loose one', async ({ page }) => {
  const r = await page.evaluate(async () => {
    const { s, wait } = T;
    const [A, B] = s.decks;
    await s.practice(A, 'harbour-lights');
    await s.practice(B, 'night-bus');
    const run = async (good: boolean) => {
      A.seek(33);
      B.seek(33);
      A.play();
      await wait(100);
      B.play();
      if (good) B.sync();
      else {
        B.setRate(1);
        B.nudge(150);
      }
      await wait(5200);
      return s.finish().blends;
    };
    return { good: await run(true), bad: await run(false) };
  });
  expect(r.good).toHaveLength(1);
  expect(r.good[0].gapMs).toBeLessThan(15);
  expect(r.good[0].tempoPct).toBeLessThan(0.01);
  expect(r.good[0].synced).toBe(true);
  expect(r.bad[0].tempoPct).toBeGreaterThan(0);
});
