import { readPads } from './gamepad';
import { codesFor, KEYMAP, readKeys, SPELL_KEYS } from './keyboard';
import { session, type ButtonName } from './session';
import { settings } from './settings';

const NAMES = Object.keys(KEYMAP) as ButtonName[];

/** Buttons of pads and the touch screen that also serve another action. */
const ALSO: Partial<Record<ButtonName, ButtonName>> = { interact: 'up', confirm: 'jump', cancel: 'heal' };

/** Merges keyboard, mouse, touch and gamepad buttons, and tracks "pressed this frame". */
export class Controls {
  private held = {} as Record<ButtonName, boolean>;
  private prev = {} as Record<ButtonName, boolean>;
  /** Direction of the last spell switch. */
  switchDir = 1;
  /** Spell picked with a number key this frame (0-based), or -1. */
  spellKey = -1;
  private spellPrev = -1;
  /** Mouse wheel this frame: -1 up, 1 down. */
  wheel = 0;
  /** ↑ or W is down on the keyboard, where it may also be the jump key. */
  private upKey = false;

  constructor() {
    // What is held while a room loads stays held, without counting as a new press.
    this.update();
    for (const n of NAMES) this.prev[n] = this.held[n];
  }

  update(): void {
    const pad = readPads();
    const keys = readKeys();
    for (const name of NAMES) {
      this.prev[name] = !!this.held[name];
      const also = ALSO[name];
      const other = (b: ButtonName) => !!session.touch[b] || !!session.touchPressed[b] || !!pad.held[b];
      this.held[name] = codesFor(name).some((c) => keys.has(c)) || other(name) || (!!also && other(also));
    }
    session.touchPressed = {};
    this.upKey = KEYMAP.up.some((c) => keys.has(c));
    this.wheel = keys.has('WheelUp') ? -1 : keys.has('WheelDown') ? 1 : 0;
    if (this.justDown('switch')) this.switchDir = pad.held.switch ? pad.switchDir : keys.has('WheelUp') ? -1 : 1;
    const n = SPELL_KEYS.findIndex((c) => keys.has(c));
    this.spellKey = n !== this.spellPrev ? n : -1;
    this.spellPrev = n;
  }

  isDown(b: ButtonName): boolean {
    return this.held[b];
  }

  justDown(b: ButtonName): boolean {
    return this.held[b] && !this.prev[b];
  }

  /** Swinging upward: ↑ is held, and not just to jump higher while running at something. */
  get aimUp(): boolean {
    if (!this.held.up) return false;
    return !(this.upKey && settings.upJump && (this.held.left || this.held.right));
  }

  /** Consumes a press so other listeners in the same frame don't see it. */
  eat(b: ButtonName): void {
    this.prev[b] = this.held[b];
  }
}

/** The single controls instance; recreated when the game scene restarts. */
export const controlsRef: { current: Controls | null } = { current: null };
