// The game's sound: one looping song at a time, plus effects. Everything is synthesised, so
// there are no files to load. Safe to call before the browser allows audio (or without it).
import { onSettings, settings } from '../settings';
import { type SongId, SONGS } from './music';
import { EFFECTS, type FxId, Kit, Player } from './synth';

const AHEAD = 0.4; // seconds of music queued in advance
const TICK = 90; // ms between looks

/** Effects that can fire many times at once play at most this often (ms). */
const GAP: Partial<Record<FxId, number>> = { coin: 50, shot: 70, hit: 40, kill: 60, block: 60, thud: 140, crumble: 90, talk: 55, grass: 40, pot: 40, step: 120, warn: 100, splash: 250, orb: 90 };

class Sound {
  private ctx: AudioContext | null = null;
  private kit!: Kit;
  private musicBus!: GainNode;
  private fxBus!: GainNode;
  private player: Player | null = null;
  private wanted: SongId | null = null;
  private lastPlayed = new Map<FxId, number>();
  private duckUntil = 0;

  /** Hooks the first touch, click, key or button press, which is when browsers allow sound. */
  install(): void {
    const unlock = () => this.unlock();
    for (const type of ['pointerup', 'touchend', 'mousedown', 'keydown']) window.addEventListener(type, unlock, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) void this.ctx.suspend();
      else void this.ctx.resume();
    });
    onSettings(() => this.applyVolume());
    setInterval(() => this.tick(), TICK);
  }

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state !== 'running' && !document.hidden) void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    try {
      const ctx = new AC({ latencyHint: 'interactive' });
      this.kit = new Kit(ctx);
      const limit = ctx.createDynamicsCompressor();
      limit.threshold.value = -10;
      limit.ratio.value = 8;
      limit.connect(ctx.destination);
      this.musicBus = ctx.createGain();
      this.fxBus = ctx.createGain();
      this.musicBus.connect(limit);
      this.fxBus.connect(limit);
      this.ctx = ctx;
      void ctx.resume();
      this.applyVolume();
      if (this.wanted) this.startSong(this.wanted);
    } catch {
      this.ctx = null; // No audio on this device: the game plays on in silence.
    }
  }

  private applyVolume(): void {
    if (!this.ctx) return;
    this.musicBus.gain.setTargetAtTime(settings.bgm * 0.8, this.ctx.currentTime, 0.05);
    this.fxBus.gain.setTargetAtTime(settings.se, this.ctx.currentTime, 0.02);
  }

  /** Changes the song (null for silence); asking for the one already playing does nothing. */
  music(id: SongId | null, fade = 0.6): void {
    if (id === this.wanted) return;
    this.wanted = id;
    if (!this.ctx) return;
    const old = this.player;
    this.player = null;
    if (old) {
      old.fade(0, fade);
      // Leave the notes already queued, and the reverb, time to die away.
      setTimeout(() => old.dispose(), (fade + AHEAD) * 1000 + 200);
    }
    if (id) this.startSong(id);
  }

  get song(): SongId | null {
    return this.wanted;
  }

  private startSong(id: SongId): void {
    const start = this.ctx!.currentTime + 0.15;
    this.player = new Player(this.kit, this.musicBus, SONGS[id], start);
    this.tick();
  }

  private tick(): void {
    const { ctx, player } = this;
    if (!ctx || !player || ctx.state !== 'running') return;
    // Muted music costs nothing.
    if (settings.bgm > 0) player.pump(ctx.currentTime + AHEAD);
    if (this.duckUntil && ctx.currentTime > this.duckUntil) {
      this.duckUntil = 0;
      player.fade(1, 0.6);
    }
  }

  fx(id: FxId): void {
    const { ctx } = this;
    if (!ctx || ctx.state !== 'running' || settings.se <= 0) return;
    const now = performance.now();
    if (now - (this.lastPlayed.get(id) ?? -1e9) < (GAP[id] ?? 25)) return;
    this.lastPlayed.set(id, now);
    EFFECTS[id](this.kit, this.fxBus, ctx.currentTime + 0.005);
    // Jingles push the music back while they play.
    const long = { levelUp: 1, item: 1, light: 1.8, victory: 2, save: 0.9 }[id as string];
    if (long && this.player) {
      this.player.fade(0.25, 0.08);
      this.duckUntil = ctx.currentTime + long;
    }
  }
}

export const sound = new Sound();
