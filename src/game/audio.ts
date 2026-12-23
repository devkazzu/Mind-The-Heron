const SCALE = [0, 2, 4, 7, 9];

/** Small synthesised sound set: plucked strings, splashes and wooden knocks. */
export class Sound {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  muted = false;

  /** Must be called from a user gesture. */
  unlock() {
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
      } catch {
        return;
      }
      this.out = this.ctx.createGain();
      this.out.gain.value = this.muted ? 0 : 0.5;
      this.out.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, len);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.out && this.ctx) this.out.gain.setTargetAtTime(m ? 0 : 0.5, this.ctx.currentTime, 0.02);
  }

  private tone(freq: number, dur: number, gain: number, type: OscillatorType, delay = 0, slideTo?: number) {
    if (!this.ctx || !this.out || this.muted) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.out);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private wash(dur: number, gain: number, from: number, to: number) {
    if (!this.ctx || !this.out || !this.noise || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    const f = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    src.buffer = this.noise;
    f.type = "bandpass";
    f.Q.value = 0.8;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.out);
    src.start(t, Math.random() * 0.4, dur);
  }

  private note(step: number) {
    return 293.66 * Math.pow(2, (SCALE[step % 5] + 12 * Math.floor(step / 5)) / 12);
  }

  pluck(chain: number) {
    const f = this.note(Math.min(chain, 12));
    this.tone(f, 0.5, 0.32, "triangle");
    this.tone(f * 2, 0.22, 0.1, "sine");
  }

  dragonfly() {
    [5, 7, 9, 12].forEach((s, i) => this.tone(this.note(s), 0.4, 0.24, "triangle", i * 0.055));
  }

  leap() {
    this.wash(0.24, 0.3, 500, 2200);
  }

  splash() {
    this.wash(0.4, 0.42, 1700, 260);
  }

  lock() {
    this.tone(880, 0.07, 0.14, "square");
  }

  strike() {
    this.tone(190, 0.18, 0.5, "sine", 0, 60);
    this.wash(0.3, 0.35, 900, 200);
  }

  hurt() {
    this.tone(330, 0.4, 0.35, "sawtooth", 0, 80);
  }

  level() {
    [0, 2, 4, 5, 7].forEach((s, i) => this.tone(this.note(s), 0.7, 0.24, "triangle", i * 0.1));
  }

  over() {
    [7, 5, 3, 0].forEach((s, i) => this.tone(this.note(s) / 2, 0.9, 0.3, "triangle", i * 0.18));
  }
}
