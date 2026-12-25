// Detects whether the player is using touch, a keyboard or a game controller, and words controls to match.

export type InputMode = 'touch' | 'keyboard' | 'gamepad';

type Listener = (mode: InputMode) => void;

function detect(): InputMode {
  try {
    if (window.matchMedia?.('(pointer: coarse)').matches) return 'touch';
  } catch {
    /* ignore */
  }
  return 'ontouchstart' in window && navigator.maxTouchPoints > 0 && !window.matchMedia?.('(pointer: fine)').matches ? 'touch' : 'keyboard';
}

export const inputMode: { current: InputMode } = { current: typeof window === 'undefined' ? 'keyboard' : detect() };
const listeners = new Set<Listener>();

export function setInputMode(mode: InputMode): void {
  if (inputMode.current === mode) return;
  inputMode.current = mode;
  for (const l of listeners) l(mode);
}

/** Subscribes to mode changes; returns an unsubscribe function. */
export function onInputMode(l: Listener): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** How the keyboard is being played, which decides the names of the keys in texts. */
export type KeyStyle = 'mouse' | 'keys' | 'arrows';
export const keyStyle: { current: KeyStyle } = { current: 'mouse' };

export function setKeyStyle(style: KeyStyle): void {
  if (keyStyle.current === style) return;
  keyStyle.current = style;
  if (inputMode.current === 'keyboard') for (const l of listeners) l('keyboard');
}

/** Switches to touch wording on the first touch (see keyboard.ts and gamepad.ts for the others). */
export function watchInputMode(): void {
  window.addEventListener('touchstart', () => setInputMode('touch'), { passive: true });
}

export type ControlName = 'jump' | 'attack' | 'magic' | 'switch' | 'heal' | 'ether' | 'menu' | 'up' | 'down' | 'move' | 'confirm' | 'cancel' | 'interact' | 'dash';

const LABELS: Record<InputMode, Record<ControlName, string>> = {
  keyboard: {
    jump: 'スペース',
    attack: '左クリック',
    magic: '右クリック',
    switch: 'ホイール',
    heal: 'Q',
    ether: 'R',
    menu: 'Esc',
    up: 'W',
    down: 'S',
    move: 'A / D',
    confirm: 'Enter',
    cancel: 'Esc',
    interact: 'E',
    dash: 'Shift',
  },
  gamepad: {
    jump: 'A',
    attack: 'X',
    magic: 'Y',
    switch: 'LB / RB',
    heal: 'B',
    ether: 'LT',
    menu: 'START',
    up: '↑',
    down: '↓',
    move: '← →',
    confirm: 'A',
    cancel: 'B',
    interact: '↑',
    dash: '同じ方向に2回',
  },
  touch: {
    jump: '［ジャンプ］',
    attack: '［剣］',
    magic: '［魔法］',
    switch: '［切替］',
    heal: '［回復］',
    ether: '［MP］',
    menu: '［MENU］',
    up: '［▲］',
    down: '［▼］',
    move: '［◀ ▶］',
    confirm: 'タップ',
    cancel: '［✕］',
    interact: '「話す」などのボタン',
    dash: '同じ方向に2回',
  },
};

/** Names that differ from the mouse style. */
const STYLES: Record<KeyStyle, Partial<Record<ControlName, string>>> = {
  mouse: {},
  keys: { attack: 'J', magic: 'K', switch: 'V' },
  arrows: { attack: 'X', magic: 'C', switch: 'V', up: '↑', down: '↓', move: '← →' },
};

export function label(name: ControlName, mode: InputMode = inputMode.current): string {
  return (mode === 'keyboard' && STYLES[keyStyle.current][name]) || LABELS[mode][name];
}

/** Replaces {jump}, {attack}, ... with the right words for the current input mode. */
export function fmt(text: string, mode: InputMode = inputMode.current): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in LABELS[mode] ? label(k as ControlName, mode) : m));
}

/** Picks a phrasing for touch or for buttons; {names} in the text become the right keys (see fmt). */
export function byMode<T>(keyboard: T, touch: T, mode: InputMode = inputMode.current): T {
  const v = mode === 'touch' ? touch : keyboard;
  return typeof v === 'string' ? (fmt(v, mode) as T) : v;
}
