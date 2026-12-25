// Game controllers (standard layout: Xbox / PlayStation / Switch pads on PC, Android and iPad).
import { setInputMode } from './inputMode';
import type { ButtonName } from './session';

/** Standard-layout button numbers for each action. */
const MAP: Partial<Record<ButtonName, number[]>> = {
  left: [14],
  right: [15],
  up: [12],
  down: [13],
  jump: [0],
  heal: [1],
  attack: [2],
  magic: [3, 7],
  switch: [4, 5],
  ether: [6],
  menu: [8, 9],
  dash: [10],
};

/** Buttons held on any connected pad. `switchDir` is -1 for the left shoulder. */
export function readPads(): { held: Partial<Record<ButtonName, boolean>>; switchDir: number } {
  const held: Partial<Record<ButtonName, boolean>> = {};
  let switchDir = 1;
  const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
  for (const p of pads) {
    if (!p?.connected) continue;
    for (const [name, ids] of Object.entries(MAP) as [ButtonName, number[]][]) if (ids.some((i) => p.buttons[i]?.pressed)) held[name] = true;
    if (p.buttons[4]?.pressed) switchDir = -1;
    const [x = 0, y = 0] = p.axes;
    if (x < -0.4) held.left = true;
    if (x > 0.4) held.right = true;
    // A firmer push for up and down, so running doesn't trip them.
    if (y < -0.6) held.up = true;
    if (y > 0.6) held.down = true;
  }
  if (Object.keys(held).length) setInputMode('gamepad');
  return { held, switchDir };
}

/** Edge detection for scenes that have no Controls (title, ending). */
export class PadPresses {
  private prev: Partial<Record<ButtonName, boolean>> = readPads().held;

  /** Buttons that went down since the last call. */
  read(): Partial<Record<ButtonName, boolean>> {
    const { held } = readPads();
    const out: Partial<Record<ButtonName, boolean>> = {};
    for (const k of Object.keys(held) as ButtonName[]) if (!this.prev[k]) out[k] = true;
    this.prev = held;
    return out;
  }
}
