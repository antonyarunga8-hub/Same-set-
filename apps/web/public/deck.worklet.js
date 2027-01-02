/* global registerProcessor, AudioWorkletProcessor, sampleRate, currentTime */
/** One deck. Speed and pitch move together, as on a turntable. Loops and starts are exact to the sample. */
class Deck extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ch = null;
    this.pos = 0;
    this.rate = 1;
    this.want = 1;
    this.on = false;
    this.start = 0;
    this.gain = 0;
    this.loop = null;
    this.tick = 0;
    this.port.onmessage = ({ data: m }) => {
      if (m.load) {
        this.ch = m.load;
        this.ratio = m.rate / sampleRate;
        this.pos = 0;
        this.on = false;
        this.loop = null;
      }
      if (m.rate !== undefined && !m.load) this.want = m.rate;
      if (m.seek !== undefined) {
        this.pos = Math.max(0, m.seek * sampleRate * this.ratio);
        this.gain = 0;
      }
      if (m.nudge) this.pos = Math.max(0, this.pos + m.nudge * sampleRate * this.ratio);
      if (m.loop !== undefined) this.loop = m.loop && m.loop.map((t) => t * sampleRate * this.ratio);
      if (m.play !== undefined) {
        this.on = m.play;
        this.start = m.at || 0;
      }
      this.say();
    };
  }
  say() {
    this.port.postMessage({ t: this.ch ? this.pos / (sampleRate * this.ratio) : 0, at: currentTime, playing: this.on });
  }
  process(_, [out]) {
    const ch = this.ch,
      n = out[0].length;
    if (ch && (this.on || this.gain > 0)) {
      const len = ch[0].length;
      for (let i = 0; i < n; i++) {
        const live = this.on && currentTime + i / sampleRate >= this.start;
        if (!live && this.gain === 0) continue;
        // Three milliseconds of fade, so starting, stopping and jumping never click.
        this.gain = live
          ? Math.min(1, this.gain + 1 / (0.003 * sampleRate))
          : Math.max(0, this.gain - 1 / (0.003 * sampleRate));
        this.rate += (this.want - this.rate) * 0.002;
        if (Math.abs(this.want - this.rate) < 1e-7) this.rate = this.want;
        const k = Math.floor(this.pos),
          f = this.pos - k;
        for (let c = 0; c < out.length; c++) {
          const x = ch[Math.min(c, ch.length - 1)];
          const a = x[k - 1] || 0,
            b = x[k] || 0,
            d = x[k + 1] || 0,
            e = x[k + 2] || 0;
          const c1 = (d - a) / 2,
            c2 = a - 2.5 * b + 2 * d - e / 2,
            c3 = (e - a) / 2 + 1.5 * (b - d);
          out[c][i] = (((c3 * f + c2) * f + c1) * f + b) * this.gain;
        }
        this.pos += this.rate * this.ratio;
        if (this.loop && live && this.pos >= this.loop[1] && this.pos - this.rate * this.ratio < this.loop[1])
          this.pos -= this.loop[1] - this.loop[0];
        if (this.pos >= len) {
          this.on = false;
          this.gain = 0;
          this.pos = len;
          this.port.postMessage({ ended: true });
          break;
        }
      }
    }
    if (++this.tick % 8 === 0) this.say();
    return true;
  }
}
registerProcessor('deck', Deck);

/** Passes sound through untouched and reports the true highest sample, so clipping cannot be missed between screen updates. */
class Meter extends AudioWorkletProcessor {
  constructor() {
    super();
    this.peak = 0;
    this.n = 0;
  }
  process([input], [out]) {
    for (let c = 0; c < out.length; c++) {
      const x = input[Math.min(c, input.length - 1)];
      if (!x) continue;
      out[c].set(x);
      for (let i = 0; i < x.length; i++) {
        const a = Math.abs(x[i]);
        if (a > this.peak) this.peak = a;
      }
    }
    if (++this.n % 12 === 0) {
      this.port.postMessage(this.peak);
      this.peak = 0;
    }
    return true;
  }
}
registerProcessor('meter', Meter);
