// Turns scores and sound effects into Web Audio nodes. Works on any BaseAudioContext, so the
// output can also be rendered offline and measured.
import { compose, type Note, type Score, type Song, type Voice } from './music';

const freq = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

/** Shared pieces of one audio context: noise, waveforms, reverb. */
export class Kit {
  readonly noise: AudioBuffer;
  readonly pulse: PeriodicWave;
  private impulse: AudioBuffer;

  constructor(readonly ctx: BaseAudioContext) {
    const rate = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, rate, rate);
    const n = this.noise.getChannelData(0);
    for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
    // A 25% pulse wave, the classic console lead, with its top harmonics softened.
    const N = 24;
    const real = new Float32Array(N);
    const imag = new Float32Array(N);
    for (let k = 1; k < N; k++) real[k] = ((2 / (k * Math.PI)) * Math.sin(k * Math.PI * 0.25)) / (1 + k * 0.06);
    this.pulse = ctx.createPeriodicWave(real, imag);
    const len = Math.floor(rate * 1.8);
    this.impulse = ctx.createBuffer(2, len, rate);
    for (let c = 0; c < 2; c++) {
      const d = this.impulse.getChannelData(c);
      let low = 0;
      for (let i = 0; i < len; i++) {
        low += (Math.random() * 2 - 1 - low) * 0.35;
        d[i] = low * Math.pow(1 - i / len, 3);
      }
    }
  }

  reverb(): ConvolverNode {
    const c = this.ctx.createConvolver();
    c.buffer = this.impulse;
    return c;
  }
}

function tone(kit: Kit, out: AudioNode, voice: Voice, note: number, at: number, dur: number, vol: number): void {
  const { ctx } = kit;
  const g = ctx.createGain();
  g.connect(out);
  const f = freq(note);
  const osc = (type: OscillatorType | 'pulse', hz: number, into: AudioNode, stop: number): OscillatorNode => {
    const o = ctx.createOscillator();
    if (type === 'pulse') o.setPeriodicWave(kit.pulse);
    else o.type = type;
    o.frequency.value = hz;
    o.connect(into);
    o.start(at);
    o.stop(stop);
    return o;
  };
  const p = g.gain;
  p.setValueAtTime(0.0001, at);
  if (voice === 'bell') {
    const end = at + Math.max(dur, 0.5) + 0.7;
    p.linearRampToValueAtTime(vol, at + 0.006);
    p.exponentialRampToValueAtTime(0.0001, end);
    osc('sine', f, g, end);
    const over = ctx.createGain();
    over.gain.setValueAtTime(0.35, at);
    over.gain.exponentialRampToValueAtTime(0.001, at + 0.35);
    over.connect(g);
    osc('sine', f * 3, over, at + 0.4);
    return;
  }
  const soft = voice === 'flute';
  const rel = soft ? 0.12 : 0.07;
  const end = at + dur + rel;
  p.linearRampToValueAtTime(vol, at + (soft ? 0.035 : 0.008));
  p.linearRampToValueAtTime(vol * (soft ? 0.8 : 0.6), at + Math.min(dur, 0.25));
  p.setValueAtTime(vol * (soft ? 0.8 : 0.6), at + Math.max(dur * 0.92, Math.min(dur, 0.25)));
  p.linearRampToValueAtTime(0.0001, end);
  const main = osc(soft ? 'triangle' : voice === 'saw' ? 'sawtooth' : 'pulse', f, g, end);
  if (voice === 'saw') osc('pulse', f * 1.004, g, end);
  if (dur > 0.35) {
    // Long notes sing.
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.value = 5.4;
    depth.gain.setValueAtTime(0, at + 0.18);
    depth.gain.linearRampToValueAtTime(f * 0.006, at + 0.4);
    lfo.connect(depth).connect(main.frequency);
    lfo.start(at);
    lfo.stop(end);
  }
}

function burst(kit: Kit, out: AudioNode, at: number, dur: number, vol: number, filter: BiquadFilterType, from: number, to = from, q = 0.8): void {
  const { ctx } = kit;
  const src = ctx.createBufferSource();
  src.buffer = kit.noise;
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = filter;
  f.Q.value = q;
  f.frequency.setValueAtTime(from, at);
  if (to !== from) f.frequency.exponentialRampToValueAtTime(to, at + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(f).connect(g).connect(out);
  src.start(at, Math.random() * 0.5);
  src.stop(at + dur + 0.02);
}

/** A pitch that slides from one frequency to another while fading: most effects are built of these. */
function sweep(kit: Kit, out: AudioNode, at: number, dur: number, vol: number, type: OscillatorType | 'pulse', from: number, to: number): void {
  const { ctx } = kit;
  const o = ctx.createOscillator();
  if (type === 'pulse') o.setPeriodicWave(kit.pulse);
  else o.type = type;
  o.frequency.setValueAtTime(from, at);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(vol, at + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(out);
  o.start(at);
  o.stop(at + dur + 0.02);
}

function drum(kit: Kit, out: AudioNode, hit: string, at: number): void {
  if (hit === 'k') sweep(kit, out, at, 0.16, 0.5, 'sine', 150, 48);
  else if (hit === 's') {
    burst(kit, out, at, 0.13, 0.2, 'highpass', 1400);
    sweep(kit, out, at, 0.08, 0.16, 'triangle', 220, 140);
  } else if (hit === 'h') burst(kit, out, at, 0.04, 0.07, 'highpass', 7000);
  else if (hit === 't') sweep(kit, out, at, 0.2, 0.32, 'sine', 170, 80);
}

/** One song, looping: call `pump` often, and it queues whatever is due soon. */
export class Player {
  readonly out: GainNode;
  private score: Score;
  private events: { at: number; play: (t: number) => void }[] = [];
  private next = 0;
  private loopStart: number;
  private eighth: number;
  private nodes: AudioNode[];

  constructor(
    private kit: Kit,
    dest: AudioNode,
    song: Song,
    start: number,
  ) {
    const { ctx } = kit;
    this.score = compose(song);
    this.eighth = 30 / song.bpm;
    this.loopStart = start;
    this.out = ctx.createGain();
    this.out.connect(dest);
    const dry = ctx.createGain();
    dry.gain.value = song.gain;
    dry.connect(this.out);
    const wet = ctx.createGain();
    wet.gain.value = song.space * 0.9;
    const rev = kit.reverb();
    wet.connect(rev).connect(dry);
    const channel = (vol: number, pan: number, send: number, cutoff = 0): AudioNode => {
      const g = ctx.createGain();
      g.gain.value = vol;
      let tail: AudioNode = g;
      if (cutoff) {
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = cutoff;
        tail = g.connect(f);
      }
      if (pan && ctx.createStereoPanner) {
        const p = ctx.createStereoPanner();
        p.pan.value = pan;
        tail = tail.connect(p);
      }
      tail.connect(dry);
      if (send) {
        const s = ctx.createGain();
        s.gain.value = send;
        tail.connect(s).connect(wet);
      }
      return g;
    };
    const lead = channel(1, 0.08, 0.6, song.lead === 'saw' ? 2600 : 5200);
    const arp = channel(1, -0.28, 0.7, 3000);
    const bass = channel(1, 0, 0, song.bass === 'hard' ? 900 : 1400);
    const pad = channel(1, 0.2, 0.5, 900);
    const drums = channel(0.8, 0, 0.06);
    this.nodes = [dry, wet, rev];
    const LEAD: Record<Voice, number> = { pulse: 0.17, flute: 0.3, bell: 0.26, saw: 0.11 };
    const ARP: Record<Voice, number> = { pulse: 0.06, flute: 0.13, bell: 0.1, saw: 0.04 };
    const add = (list: Note[], play: (n: Note, t: number, d: number) => void) => {
      for (const n of list) this.events.push({ at: n.at, play: (t) => play(n, t, n.len * this.eighth) });
    };
    const av = song.arp ?? 'pulse';
    add(this.score.lead, (n, t, d) => tone(kit, lead, song.lead, n.midi, t, d * 0.94, LEAD[song.lead]));
    add(this.score.arp, (n, t, d) => tone(kit, arp, av, n.midi, t, d * 0.7, ARP[av]));
    add(this.score.bass, (n, t, d) => tone(kit, bass, song.bass === 'hard' ? 'saw' : 'flute', n.midi, t, d * 0.85, song.bass === 'hard' ? 0.17 : 0.38));
    add(this.score.pad, (n, t, d) => tone(kit, pad, 'saw', n.midi + 12, t, d, 0.022));
    for (const d of this.score.drums) for (const h of d.hit) this.events.push({ at: d.at, play: (t) => drum(kit, drums, h, t) });
    this.events.sort((a, b) => a.at - b.at);
  }

  get loopSeconds(): number {
    return this.score.length * this.eighth;
  }

  /** Queues every note that starts before `until` (context time). */
  pump(until: number): void {
    const now = this.kit.ctx.currentTime;
    // After a long pause, jump ahead instead of playing the missed notes all at once.
    if (this.loopStart + this.loopSeconds < now - 1) {
      this.loopStart = now + 0.05;
      this.next = 0;
    }
    for (;;) {
      const e = this.events[this.next];
      const t = this.loopStart + e.at * this.eighth;
      if (t >= until) return;
      if (t >= now - 0.05) e.play(Math.max(t, now));
      this.next += 1;
      if (this.next === this.events.length) {
        this.next = 0;
        this.loopStart += this.loopSeconds;
      }
    }
  }

  fade(to: number, seconds: number): void {
    const g = this.out.gain;
    const now = this.kit.ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(to, now + seconds);
  }

  dispose(): void {
    this.out.disconnect();
    for (const n of this.nodes) n.disconnect();
  }
}

// ---------------------------------------------------------------- sound effects

type Fx = (k: Kit, o: AudioNode, t: number) => void;

const jingle =
  (voice: Voice, vol: number, notes: [midi: number, at: number, len: number][]): Fx =>
  (k, o, t) =>
    notes.forEach(([n, a, l]) => tone(k, o, voice, n, t + a, l, vol));

export const EFFECTS = {
  // Sword
  swing1: (k, o, t) => burst(k, o, t, 0.13, 0.55, 'bandpass', 1300, 3600, 1.2),
  swing2: (k, o, t) => burst(k, o, t, 0.13, 0.55, 'bandpass', 3400, 1300, 1.2),
  swing3: (k, o, t) => {
    burst(k, o, t, 0.22, 0.7, 'bandpass', 800, 4200, 1);
    sweep(k, o, t, 0.16, 0.08, 'sawtooth', 240, 620);
  },
  charged: (k, o, t) => {
    tone(k, o, 'bell', 88, t, 0.1, 0.16);
    tone(k, o, 'bell', 95, t + 0.06, 0.15, 0.14);
  },
  release: (k, o, t) => {
    burst(k, o, t, 0.35, 0.55, 'bandpass', 500, 5200, 0.8);
    sweep(k, o, t, 0.3, 0.2, 'sawtooth', 160, 900);
  },
  hit: (k, o, t) => {
    burst(k, o, t, 0.09, 0.5, 'lowpass', 3800, 500);
    sweep(k, o, t, 0.1, 0.3, 'pulse', 340, 90);
  },
  hitStrong: (k, o, t) => {
    burst(k, o, t, 0.18, 0.7, 'lowpass', 5200, 300);
    sweep(k, o, t, 0.2, 0.42, 'pulse', 300, 55);
  },
  kill: (k, o, t) => {
    burst(k, o, t, 0.28, 0.4, 'bandpass', 2400, 300);
    sweep(k, o, t, 0.24, 0.24, 'pulse', 620, 70);
  },
  block: (k, o, t) => {
    sweep(k, o, t, 0.09, 0.16, 'pulse', 2100, 1700);
    burst(k, o, t, 0.05, 0.25, 'highpass', 4500);
  },
  parry: (k, o, t) => {
    burst(k, o, t, 0.08, 0.5, 'highpass', 3600);
    for (const n of [86, 93, 98]) tone(k, o, 'bell', n, t, 0.35, 0.2);
    sweep(k, o, t, 0.3, 0.12, 'sawtooth', 1500, 2600);
  },
  // Rio
  jump: (k, o, t) => sweep(k, o, t, 0.13, 0.16, 'pulse', 240, 520),
  jump2: (k, o, t) => {
    sweep(k, o, t, 0.17, 0.17, 'pulse', 360, 880);
    burst(k, o, t, 0.12, 0.1, 'bandpass', 2400, 4800);
  },
  land: (k, o, t) => burst(k, o, t, 0.07, 0.5, 'lowpass', 700, 200),
  step: (k, o, t) => burst(k, o, t, 0.04, 0.2, 'lowpass', 1100, 500),
  hurt: (k, o, t) => {
    sweep(k, o, t, 0.26, 0.34, 'sawtooth', 420, 90);
    burst(k, o, t, 0.12, 0.4, 'lowpass', 2600, 400);
  },
  die: (k, o, t) => {
    [69, 65, 62, 57, 50].forEach((n, i) => tone(k, o, 'pulse', n, t + i * 0.16, 0.16, 0.2));
    sweep(k, o, t, 1.1, 0.2, 'sawtooth', 300, 40);
  },
  splash: (k, o, t) => burst(k, o, t, 0.35, 0.34, 'bandpass', 900, 2800, 0.6),
  // Magic
  bolt: (k, o, t) => {
    sweep(k, o, t, 0.2, 0.2, 'triangle', 1500, 420);
    tone(k, o, 'bell', 91, t, 0.1, 0.12);
  },
  rift: (k, o, t) => {
    burst(k, o, t, 0.26, 0.34, 'bandpass', 600, 6200, 2);
    sweep(k, o, t, 0.24, 0.16, 'sine', 300, 1900);
  },
  bombSet: (k, o, t) => sweep(k, o, t, 0.12, 0.2, 'square', 180, 260),
  explode: (k, o, t) => {
    burst(k, o, t, 0.8, 0.9, 'lowpass', 2600, 70);
    sweep(k, o, t, 0.5, 0.6, 'sine', 130, 30);
  },
  ward: (k, o, t) => [74, 78, 81, 86].forEach((n, i) => tone(k, o, 'bell', n, t + i * 0.05, 0.6, 0.13)),
  reflect: (k, o, t) => {
    tone(k, o, 'bell', 90, t, 0.15, 0.2);
    sweep(k, o, t, 0.16, 0.14, 'pulse', 600, 1500);
  },
  heal: (k, o, t) => [72, 76, 79, 84].forEach((n, i) => tone(k, o, 'bell', n, t + i * 0.06, 0.25, 0.16)),
  // World
  coin: (k, o, t) => {
    tone(k, o, 'pulse', 83, t, 0.05, 0.09);
    tone(k, o, 'pulse', 88, t + 0.05, 0.16, 0.09);
  },
  heart: (k, o, t) => [76, 81].forEach((n, i) => tone(k, o, 'bell', n, t + i * 0.07, 0.16, 0.18)),
  orb: (k, o, t) => [79, 86].forEach((n, i) => tone(k, o, 'bell', n, t + i * 0.08, 0.3, 0.2)),
  pot: (k, o, t) => {
    burst(k, o, t, 0.14, 0.34, 'highpass', 1800);
    sweep(k, o, t, 0.08, 0.18, 'triangle', 900, 300);
  },
  grass: (k, o, t) => burst(k, o, t, 0.1, 0.2, 'highpass', 3200),
  chest: (k, o, t) => {
    burst(k, o, t, 0.12, 0.25, 'lowpass', 900, 400);
    [67, 71, 74, 79].forEach((n, i) => tone(k, o, 'pulse', n, t + 0.1 + i * 0.07, 0.12, 0.13));
  },
  unlock: (k, o, t) => {
    burst(k, o, t, 0.05, 0.4, 'bandpass', 2600);
    burst(k, o, t + 0.11, 0.09, 0.5, 'lowpass', 1300, 300);
  },
  gate: (k, o, t) => {
    burst(k, o, t, 0.7, 0.45, 'lowpass', 420, 160);
    sweep(k, o, t + 0.55, 0.2, 0.4, 'sine', 110, 45);
  },
  door: (k, o, t) => burst(k, o, t, 0.2, 0.3, 'lowpass', 600, 220),
  crumble: (k, o, t) => burst(k, o, t, 0.3, 0.3, 'lowpass', 1100, 180),
  save: (k, o, t) => [69, 74, 78, 81, 86].forEach((n, i) => tone(k, o, 'bell', n, t + i * 0.11, 0.6, 0.17)),
  thud: (k, o, t) => {
    sweep(k, o, t, 0.3, 0.5, 'sine', 110, 34);
    burst(k, o, t, 0.2, 0.3, 'lowpass', 500, 90);
  },
  shot: (k, o, t) => sweep(k, o, t, 0.12, 0.09, 'triangle', 700, 260),
  roar: (k, o, t) => {
    sweep(k, o, t, 0.9, 0.34, 'sawtooth', 150, 48);
    sweep(k, o, t, 0.85, 0.24, 'square', 97, 41);
    burst(k, o, t, 0.9, 0.4, 'lowpass', 1100, 160);
  },
  warn: (k, o, t) => sweep(k, o, t, 0.12, 0.08, 'pulse', 880, 940),
  // Menus and jingles
  move: (k, o, t) => tone(k, o, 'pulse', 81, t, 0.025, 0.07),
  ok: (k, o, t) => [81, 88].forEach((n, i) => tone(k, o, 'pulse', n, t + i * 0.045, 0.05, 0.08)),
  cancel: (k, o, t) => [79, 72].forEach((n, i) => tone(k, o, 'pulse', n, t + i * 0.045, 0.05, 0.08)),
  error: (k, o, t) => [55, 54].forEach((n, i) => tone(k, o, 'pulse', n, t + i * 0.09, 0.07, 0.13)),
  talk: (k, o, t) => tone(k, o, 'pulse', 69 + Math.floor(Math.random() * 4), t, 0.018, 0.035),
  buy: (k, o, t) => [83, 88, 95].forEach((n, i) => tone(k, o, 'pulse', n, t + i * 0.06, 0.08, 0.09)),
  levelUp: jingle('pulse', 0.16, [[69, 0, 0.1], [74, 0.1, 0.1], [78, 0.2, 0.1], [81, 0.3, 0.2], [78, 0.5, 0.1], [81, 0.6, 0.5], [74, 0.6, 0.5], [66, 0.6, 0.5]]),
  item: jingle('bell', 0.2, [[74, 0, 0.12], [78, 0.12, 0.12], [81, 0.24, 0.12], [86, 0.36, 0.7], [81, 0.36, 0.7], [78, 0.36, 0.7]]),
  // The first notes of the Lumina theme.
  light: jingle('bell', 0.2, [[69, 0, 0.25], [74, 0.25, 0.25], [76, 0.5, 0.25], [78, 0.75, 1], [81, 0.95, 0.9], [86, 1.15, 0.9]]),
  victory: jingle('pulse', 0.15, [[74, 0, 0.12], [74, 0.14, 0.12], [74, 0.28, 0.12], [78, 0.42, 0.3], [76, 0.74, 0.3], [78, 1.06, 0.16], [81, 1.24, 0.9], [74, 1.24, 0.9], [66, 1.24, 0.9]]),
} satisfies Record<string, Fx>;

export type FxId = keyof typeof EFFECTS;
