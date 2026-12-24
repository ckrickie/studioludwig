/**
 * mixer.js: plays the tracks of a song from 16-bit samples, all from one clock, in the browser's own sound thread (an AudioWorklet).
 * stemplayer.js starts it. The samples stay where they are: the pages of the splitter share their memory with this thread, so listening
 * takes none on top.
 *
 *   options  { samples: [Int16Array, …], both channels in turn; rate, unit, gains }
 *   in       { gains }   { from: seconds into the song, when: time of the sound clock }   { stop }   { close }
 */
class Mixer extends AudioWorkletProcessor {
  constructor({ processorOptions: { samples, rate, unit, gains } }) {
    super();
    Object.assign(this, { samples, unit, rate, want: gains, now: gains.slice(), at: 0, when: Infinity, open: true });
    this.step = rate / sampleRate;                                                    // 1, unless the browser insists on another sample rate
    this.soft = 1 - Math.exp(-1 / (0.015 * sampleRate));                              // volumes glide, or they crackle
    this.port.onmessage = ({ data: m }) => {
      if (m.gains) this.want = m.gains;
      if (m.when != null) { this.at = Math.round(m.from * this.rate); this.when = m.when; }      // between two samples it would sound a little dull
      if (m.stop || m.close) this.when = Infinity;
      if (m.close) { this.samples = []; this.open = false; }
    };
  }
  process(_, [[left, right]]) {
    const { samples, unit, now, want, step, soft } = this;
    if (!samples.length) return this.open;
    const last = samples[0].length / 2 - 1;
    for (let k = 0; k < left.length; k++) {
      for (let i = 0; i < now.length; i++) now[i] += (want[i] - now[i]) * soft;
      if (currentTime + k / sampleRate < this.when) continue;
      const i = Math.floor(this.at + 1e-6), f = Math.max(0, this.at - i);
      if (i >= last) break;                                                           // the player notices the end by itself
      let l = 0, r = 0;
      for (let t = 0; t < now.length; t++) {
        const x = samples[t], g = now[t] * unit, a = 2 * i;
        l += g * (x[a] + (x[a + 2] - x[a]) * f); r += g * (x[a + 1] + (x[a + 3] - x[a + 1]) * f);
      }
      left[k] = l; if (right) right[k] = r;
      this.at += step;
    }
    return this.open;
  }
}
registerProcessor('stem-mixer', Mixer);
