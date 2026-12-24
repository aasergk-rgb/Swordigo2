import { describe, expect, it } from 'vitest';
import { chord, compose, parseLine, songForBoss, songForRoom, SONGS, tokens } from '../src/audio/music';
import { ROOMS } from '../src/data/rooms/index';

describe('music', () => {
  it('parses notes, holds, rests and split eighths', () => {
    expect(parseLine('a4 - . | c5_d5 b4')).toEqual([
      { at: 0, len: 2, midi: 69 },
      { at: 3, len: 0.5, midi: 72 },
      { at: 3.5, len: 0.5, midi: 74 },
      { at: 4, len: 1, midi: 71 },
    ]);
    expect(chord('F#m')).toEqual({ root: 6, tones: [0, 3, 7] });
    expect(() => chord('H')).toThrow();
  });

  for (const [id, song] of Object.entries(SONGS)) {
    it(`${id}: every part fills its bars, and long notes fit the harmony`, () => {
      for (const s of song.sections) {
        const bars = tokens(s.chords);
        for (const line of [s.arp, s.bass, s.drums]) if (line) expect(tokens(line)).toHaveLength(song.beats);
        if (!s.lead) continue;
        expect(tokens(s.lead)).toHaveLength(bars.length * song.beats);
        // A note held for half a bar or more must not sit a semitone from a chord tone.
        for (const n of parseLine(s.lead)) {
          if (n.len < 4) continue;
          const { root, tones } = chord(bars[Math.floor(n.at / song.beats)]);
          const pc = (((n.midi - root) % 12) + 12) % 12;
          const clash = !tones.includes(pc) && tones.some((t) => [1, 11].includes((((pc - t) % 12) + 12) % 12));
          expect(clash, `${id}: ${n.midi} over ${bars[Math.floor(n.at / song.beats)]} at ${n.at}`).toBe(false);
        }
      }
      const score = compose(song);
      for (const n of [...score.lead, ...score.arp, ...score.bass, ...score.pad]) {
        expect(n.midi).toBeGreaterThanOrEqual(28);
        expect(n.midi).toBeLessThanOrEqual(96);
        expect(n.at + n.len).toBeLessThanOrEqual(score.length);
      }
    });
  }

  it('has a song for every room and boss', () => {
    for (const r of Object.values(ROOMS)) {
      expect(SONGS[songForRoom(r)], r.id).toBeDefined();
      if (r.id !== 'village' && r.bg !== 'village') expect(songForRoom(r), r.id).not.toBe('village');
      if (r.boss) expect(SONGS[songForBoss(r.boss)]).toBeDefined();
    }
  });
});
