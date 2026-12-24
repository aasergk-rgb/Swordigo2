import { describe, expect, it } from 'vitest';
import { ROOMS } from '../src/data/rooms/index';
import { AREA_COLORS, MAP_CELLS, MAP_H, MAP_W, mapRoom, objective } from '../src/data/worldMap';
import { newGame } from '../src/progress';

describe('world map', () => {
  it('has a place for every room, without overlaps', () => {
    const used = new Map<string, string>();
    for (const r of Object.values(ROOMS)) {
      expect(MAP_CELLS[mapRoom(r.id)], r.id).toBeDefined();
      expect(AREA_COLORS[r.area], r.area).toBeDefined();
    }
    for (const [id, [x, y, w, h]] of Object.entries(MAP_CELLS)) {
      expect(ROOMS[id], id).toBeDefined();
      expect(x + w).toBeLessThanOrEqual(MAP_W);
      expect(y + h).toBeLessThanOrEqual(MAP_H);
      for (let i = x; i < x + w; i++)
        for (let j = y; j < y + h; j++) {
          expect(used.get(`${i},${j}`), `${id} overlaps`).toBeUndefined();
          used.set(`${i},${j}`, id);
        }
    }
  });

  it('gives a new objective at each step of the story', () => {
    const s = newGame();
    const seen = [objective(s)];
    for (const f of ['talkedElder', 'metGaren', 'ch1', 'boss_rockqueen', 'boss_golem', 'boss_tempest', 'gate_dorm', 'boss_captain', 'boss_levia', 'boss_ignia', 'ch5', 'ch6', 'boss_nox', 'boss_noxgiant', 'rushClear']) {
      s.flags[f] = true;
      seen.push(objective(s));
    }
    expect(new Set(seen).size).toBe(seen.length);
  });
});
