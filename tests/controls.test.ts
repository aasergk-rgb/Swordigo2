import { afterEach, describe, expect, it } from 'vitest';
import { Controls } from '../src/input';
import { codesFor, KEYMAP } from '../src/keyboard';
import { session, type ButtonName } from '../src/session';
import { settings } from '../src/settings';

afterEach(() => {
  session.touch = {};
  session.touchPressed = {};
  settings.upJump = true;
});

describe('keyboard layout', () => {
  it('never gives one key two jobs in play', () => {
    const play: ButtonName[] = ['left', 'right', 'down', 'jump', 'attack', 'magic', 'dash', 'interact', 'heal', 'ether', 'switch', 'menu', 'map'];
    for (const upJump of [true, false]) {
      const codes = play.flatMap((b) => codesFor(b, upJump));
      expect(new Set(codes).size).toBe(codes.length);
    }
  });

  it('never both confirms and cancels, or moves and confirms', () => {
    const menu: ButtonName[] = ['up', 'down', 'left', 'right', 'confirm', 'cancel'];
    const codes = menu.flatMap((b) => KEYMAP[b]);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it('jumps with ↑ and W, or talks with them if that is switched off', () => {
    expect(codesFor('jump', true)).toContain('ArrowUp');
    expect(codesFor('interact', true)).not.toContain('KeyW');
    expect(codesFor('jump', false)).not.toContain('ArrowUp');
    expect(codesFor('interact', false)).toContain('KeyW');
  });
});

describe('controls', () => {
  it('lets the touch ▲ talk, without jumping', () => {
    const c = new Controls();
    session.touch = { up: true };
    c.update();
    expect(c.justDown('interact')).toBe(true);
    expect(c.isDown('jump')).toBe(false);
    expect(c.aimUp).toBe(true);
    c.update();
    expect(c.justDown('interact')).toBe(false);
  });

  it('does not count buttons held while a room loads as new presses', () => {
    session.touch = { jump: true };
    const c = new Controls();
    expect(c.isDown('jump')).toBe(true);
    expect(c.justDown('jump')).toBe(false);
  });
});
