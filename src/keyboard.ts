// Keyboard and mouse state. Keys are read by position (event.code), so a Japanese input method,
// caps lock or another layout doesn't get in the way, and a press shorter than a frame counts.
import { setInputMode, setKeyStyle } from './inputMode';
import { session, type ButtonName } from './session';
import { settings } from './settings';

/** Codes for each action. Mouse buttons and the wheel are codes too: Mouse0, Mouse2, WheelUp, WheelDown. */
export const KEYMAP: Record<ButtonName, string[]> = {
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  jump: ['Space', 'KeyZ'],
  attack: ['Mouse0', 'KeyJ', 'KeyX'],
  magic: ['Mouse2', 'KeyK', 'KeyC'],
  dash: ['ShiftLeft', 'ShiftRight'],
  interact: ['KeyE', 'KeyF', 'Enter', 'NumpadEnter'],
  heal: ['KeyQ'],
  ether: ['KeyR'],
  switch: ['KeyV', 'KeyL', 'WheelUp', 'WheelDown'],
  menu: ['Escape', 'Tab', 'KeyI'],
  map: ['KeyM'],
  confirm: ['Enter', 'NumpadEnter', 'Space', 'KeyE', 'KeyF', 'KeyZ', 'KeyJ'],
  cancel: ['Escape', 'Backspace', 'KeyX', 'KeyK'],
};

export const SPELL_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4'];

/** The codes of an action under the current settings: ↑ and W either jump or talk. */
export function codesFor(name: ButtonName, upJump = settings.upJump): string[] {
  const up = (name === 'jump' && upJump) || (name === 'interact' && !upJump);
  return up ? [...KEYMAP[name], ...KEYMAP.up] : KEYMAP[name];
}

const ALL = new Set([...Object.values(KEYMAP).flat(), ...SPELL_KEYS]);
const WHEEL_GAP = 140; // ms: one notch (or one flick of a trackpad) is one step

const down = new Set<string>();
/** Presses not looked at yet by the controls. */
let fresh = new Set<string>();

/** Codes held now or pressed since the last call. */
export function readKeys(): Set<string> {
  const out = new Set([...down, ...fresh]);
  fresh = new Set();
  return out;
}

export function clearKeys(): void {
  down.clear();
  fresh.clear();
}

/** Call once at startup. */
export function watchKeys(): void {
  let lastTouch = -Infinity;
  let lastWheel = -Infinity;
  const press = (code: string) => {
    down.add(code);
    fresh.add(code);
  };
  const onCanvas = (e: Event) => (e.target as HTMLElement | null)?.tagName === 'CANVAS';

  window.addEventListener('keydown', (e) => {
    // Leave browser shortcuts (Ctrl+R, Cmd+W...) alone.
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!ALL.has(e.code)) return;
    e.preventDefault();
    if (e.repeat) return;
    setInputMode('keyboard');
    if (e.code.startsWith('Arrow')) setKeyStyle('arrows');
    else if (e.code === 'KeyJ' || e.code === 'KeyK') setKeyStyle('keys');
    press(e.code);
  });
  window.addEventListener('keyup', (e) => {
    down.delete(e.code);
    // macOS swallows the key-ups of keys let go while Cmd is down.
    if (e.key === 'Meta') down.clear();
  });
  window.addEventListener('blur', clearKeys);
  document.addEventListener('visibilitychange', clearKeys);

  // The capture phase runs before the game's own mouse handling: a click that closes a window
  // still sees it open here, and so doesn't swing the sword as well.
  window.addEventListener('touchstart', () => (lastTouch = performance.now()), { passive: true, capture: true });
  window.addEventListener(
    'mousedown',
    (e) => {
      // Browsers imitate a mouse after a tap.
      if (!onCanvas(e) || performance.now() - lastTouch < 1000) return;
      setInputMode('keyboard');
      const code = `Mouse${e.button}`;
      if (!ALL.has(code) || session.uiBlocking) return;
      setKeyStyle('mouse');
      press(code);
    },
    { capture: true },
  );
  window.addEventListener('mouseup', (e) => down.delete(`Mouse${e.button}`), { capture: true });
  window.addEventListener('contextmenu', (e) => onCanvas(e) && e.preventDefault());
  window.addEventListener(
    'wheel',
    (e) => {
      const now = performance.now();
      if (!e.deltaY || e.ctrlKey || now - lastWheel < WHEEL_GAP) return;
      lastWheel = now;
      fresh.add(e.deltaY < 0 ? 'WheelUp' : 'WheelDown');
    },
    { passive: true },
  );
}
