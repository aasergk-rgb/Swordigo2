// The score, as text. Pure data and parsing (no Web Audio), so it can be unit tested.
//
// A line of notes has one token per eighth note: "d5" starts a note, "-" holds it, "." rests,
// "e5_f5" splits the eighth in two. "|" only marks the bars for the reader.
// Chords: one entry per bar. Arpeggios index into the chord's notes (3 = root an octave up).

export type Voice = 'pulse' | 'flute' | 'bell' | 'saw';

export interface Section {
  chords: string;
  lead?: string;
  /** One bar of chord-tone numbers. */
  arp?: string;
  /** r = root, f = fifth, o = octave. */
  bass?: string;
  /** k = kick, s = snare, h = hi-hat, t = tom; combine freely ("kh"). */
  drums?: string;
  pad?: boolean;
}

export interface Song {
  bpm: number;
  /** Eighth notes per bar. */
  beats: 6 | 8;
  lead: Voice;
  arp?: Voice;
  bass?: 'soft' | 'hard';
  /** Reverb amount, 0-1. */
  space: number;
  /** Overall level against the other songs. */
  gain: number;
  /** Semitones added to everything. */
  shift?: number;
  sections: Section[];
}

export interface Note {
  /** Start and length in eighths, counted from the start of the song. */
  at: number;
  len: number;
  midi: number;
}

export interface Score {
  length: number; // in eighths
  lead: Note[];
  arp: Note[];
  bass: Note[];
  pad: Note[];
  drums: { at: number; hit: string }[];
}

const STEP: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };

/** "f#4" → 66 (a4 = 69). */
export function midi(name: string): number {
  const m = /^([a-g])([#b]?)(\d)$/.exec(name);
  if (!m) throw new Error(`bad note "${name}"`);
  return 12 * (Number(m[3]) + 1) + STEP[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

const QUALITY: Record<string, number[]> = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  '7': [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
  sus4: [0, 5, 7],
};

/** Chord name → semitone of its root (0-11) and its intervals. */
export function chord(name: string): { root: number; tones: number[] } {
  const m = /^([A-G])([#b]?)(maj7|m7|sus4|m|7|)$/.exec(name);
  if (!m) throw new Error(`bad chord "${name}"`);
  const root = (STEP[m[1].toLowerCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12;
  return { root, tones: QUALITY[m[3]] };
}

export function tokens(line: string): string[] {
  return line.split(/[\s|]+/).filter(Boolean);
}

export function parseLine(line: string, start = 0): Note[] {
  const out: Note[] = [];
  let last: Note | null = null;
  tokens(line).forEach((tok, i) => {
    if (tok === '-') {
      if (last) last.len += 1;
      return;
    }
    last = null;
    if (tok === '.') return;
    const parts = tok.split('_');
    parts.forEach((p, k) => {
      last = { at: start + i + k / parts.length, len: 1 / parts.length, midi: midi(p) };
      out.push(last);
    });
  });
  return out;
}

export function compose(song: Song): Score {
  const score: Score = { length: 0, lead: [], arp: [], bass: [], pad: [], drums: [] };
  const n = song.beats;
  const up = song.shift ?? 0;
  for (const s of song.sections) {
    const bars = tokens(s.chords);
    const t0 = score.length;
    if (s.lead) score.lead.push(...parseLine(s.lead, t0));
    bars.forEach((name, bar) => {
      const at = t0 + bar * n;
      const { root, tones } = chord(name);
      if (s.arp) {
        tokens(s.arp).forEach((tok, i) => {
          if (tok === '.') return;
          const k = Number(tok);
          const midiNote = 60 + root - (root > 7 ? 12 : 0) + tones[k % tones.length] + 12 * Math.floor(k / tones.length);
          score.arp.push({ at: at + i, len: 1, midi: midiNote });
        });
      }
      if (s.bass) {
        const base = root < 4 ? 48 + root : 36 + root; // kept high enough for phone speakers
        let last: Note | null = null;
        tokens(s.bass).forEach((tok, i) => {
          if (tok === '-') {
            if (last) last.len += 1;
            return;
          }
          last = null;
          if (tok === '.') return;
          last = { at: at + i, len: 1, midi: base + (tok === 'f' ? 7 : tok === 'o' ? 12 : 0) };
          score.bass.push(last);
        });
      }
      if (s.pad) for (const t of tones) score.pad.push({ at, len: n, midi: 48 + ((root + t) % 12) });
      if (s.drums) tokens(s.drums).forEach((tok, i) => tok !== '.' && score.drums.push({ at: at + i, hit: tok }));
    });
    score.length += bars.length * n;
  }
  if (up) for (const part of [score.lead, score.arp, score.bass, score.pad]) for (const note of part) note.midi += up;
  return score;
}

// ---------------------------------------------------------------- the songs

// The Lumina theme: a rising call (a-d-e-f#) that comes back, darkened, in the capital, and in
// full light at the end of the last battle.
const LUMINA_A = 'a4 - d5 - e5 - f#5 - | e5 - - d5 c#5 - a4 - | b4 - d5 - f#5 - a5 - | g5 - - f#5 d5 - - - | a4 - d5 - e5 - f#5 - | a5 - - f#5 e5 - - - | g5 - f#5 - d5 - b4 - | e5 - - - c#5 - . .';
const LUMINA_B = 'f#5 - - e5 d5 - - - | b4 - d5 - g5 - - f#5 | f#5 - - - e5 - d5 - | c#5 - e5 - a4 - - - | f#5 - - g5 a5 - - - | b5 - a5 - g5 - d5 - | e5 - - f#5 g5 - f#5 - | e5 - - - - - . .';

const title: Song = {
  bpm: 84,
  beats: 8,
  lead: 'flute',
  arp: 'bell',
  space: 0.45,
  gain: 0.9,
  sections: [
    { chords: 'D A Bm G', arp: '0 1 2 3 4 3 2 1', pad: true },
    { chords: 'D A Bm G D A G A', lead: LUMINA_A, arp: '0 1 2 3 4 3 2 1', bass: 'r - - - f - - -', pad: true },
    { chords: 'Bm G D A Bm G Em A', lead: LUMINA_B, arp: '0 2 3 4 5 4 3 2', bass: 'r - - r f - - -', drums: 'k . h . s . h .', pad: true },
  ],
};

const village: Song = {
  bpm: 104,
  beats: 6,
  lead: 'flute',
  arp: 'pulse',
  space: 0.25,
  gain: 0.8,
  sections: [
    {
      chords: 'G C G D Em C D G',
      lead: 'd5 - g5 - a5 - | g5 - - e5 c5 - | b4 - d5 - g5 - | f#5 - - - d5 - | e5 - g5 - b5 - | a5 - g5 - e5 - | a5 - f#5 - d5 - | g5 - - - . .',
      arp: '. . 1 . 2 .',
      bass: 'r - . . . .',
      pad: true,
    },
    {
      chords: 'C D Bm Em Am D G G',
      lead: 'e5 - - d5 c5 - | d5 - f#5 - a5 - | b5 - - a5 f#5 - | g5 - - - e5 - | c5 - e5 - a5 - | f#5 - g5 - a5 - | g5 - - - d5 - | g5 - - - . .',
      arp: '0 1 2 3 2 1',
      bass: 'r - - f - -',
      drums: 'k . h . h .',
      pad: true,
    },
  ],
};

const villageNight: Song = {
  bpm: 76,
  beats: 6,
  lead: 'bell',
  arp: 'bell',
  space: 0.55,
  gain: 1.35,
  sections: [
    {
      chords: 'Em C G D Em C Am B',
      lead: 'b4 - e5 - f#5 - | g5 - - e5 c5 - | b4 - d5 - g5 - | f#5 - - - d5 - | e5 - g5 - b5 - | a5 - g5 - e5 - | c5 - e5 - a5 - | f#5 - d#5 - b4 -',
      arp: '0 . 1 . 2 .',
      pad: true,
    },
    { chords: 'C D Em Em', arp: '0 1 2 3 2 1', bass: 'r - - - - -', pad: true },
  ],
};

const forest: Song = {
  bpm: 94,
  beats: 8,
  lead: 'flute',
  arp: 'pulse',
  space: 0.4,
  gain: 0.7,
  sections: [
    {
      chords: 'Am F C G Am F Dm E',
      lead: 'e5 - - d5 c5 - b4 - | c5 - a4 - - - . . | g4 - c5 - e5 - g5 - | d5 - - - b4 - d5 - | e5 - - d5 c5 - e5 - | a5 - - g5 f5 - - - | f5 - e5 - d5 - a4 - | b4 - - - g#4 - . .',
      arp: '0 . 2 . 3 . 2 .',
      bass: 'r - - - . . f -',
      pad: true,
    },
    {
      chords: 'F G Em Am F G E E',
      lead: 'a5 - - g5 a5 - c6 - | b5 - - a5 g5 - d5 - | g5 - - e5 b4 - e5 - | c5 - - - a4 - - - | f5 - - e5 f5 - a5 - | g5 - - f5 d5 - b4 - | e5 - - - g#5 - - - | b5 - g#5 - e5 - . .',
      arp: '0 1 2 3 4 3 2 1',
      bass: 'r - - r f - - -',
      drums: 'k . . h . . h .',
      pad: true,
    },
  ],
};

const forestDeep: Song = {
  bpm: 72,
  beats: 8,
  lead: 'bell',
  arp: 'flute',
  space: 0.65,
  gain: 1.6,
  shift: -3,
  sections: [
    {
      chords: 'Am F Dm E Am F E E',
      lead: 'e5 - - - c5 - - - | a4 - - - . . . . | d5 - - - f5 - a5 - | g#5 - - - - - . . | e5 - - d5 c5 - - - | f5 - - - a4 - - - | b4 - - - e5 - - - | g#4 - - - . . . .',
      arp: '0 . . 1 . . 2 .',
      pad: true,
    },
    { chords: 'Am Am F E', arp: '0 . 2 . 3 . 2 .', bass: 'r - - - - - - -', pad: true },
  ],
};

const road: Song = {
  bpm: 126,
  beats: 8,
  lead: 'pulse',
  arp: 'pulse',
  space: 0.2,
  gain: 0.75,
  sections: [
    {
      chords: 'C G Am F C G F G',
      lead: 'g4 - c5 d5 e5 - g5 - | d5 - - e5 d5 b4 g4 - | c5 - e5 - a5 - g5 e5 | f5 - - g5 f5 - c5 - | e5 - c5 d5 e5 - g5 - | b5 - - a5 g5 - d5 - | a5 - g5 f5 e5 f5 a5 - | g5 - - - . . g4 -',
      arp: '0 . 1 2 . 1 2 .',
      bass: 'r - . r f - . f',
      drums: 'k . h h s . h .',
      pad: true,
    },
    {
      chords: 'Am Em F C Dm Am F G',
      lead: 'a5 - - g5 e5 - c5 - | b4 - e5 - g5 - - - | a5 - g5 f5 c5 - f5 - | e5 - - - g5 - - - | f5 - e5 d5 a5 - f5 - | e5 - - c5 a4 - - - | c5 - d5 - f5 - a5 - | g5 - f5 - d5 - b4 -',
      arp: '0 1 2 3 2 1 2 1',
      bass: 'r - . r o - f -',
      drums: 'k . h k s . h h',
      pad: true,
    },
  ],
};

const dorm: Song = {
  bpm: 98,
  beats: 8,
  lead: 'pulse',
  arp: 'flute',
  space: 0.25,
  gain: 0.85,
  sections: [
    {
      chords: 'Dm Dm Gm Dm Bb F Gm A',
      lead: 'd5 - f5 - a5 - g5 f5 | e5 - d5 - a4 - - - | bb4 - d5 - g5 - f5 e5 | f5 - - e5 d5 - . . | d5 - f5 - bb5 - a5 g5 | a5 - - f5 c5 - - - | bb4 - d5 - g5 - f5 - | e5 - c#5 - a4 - . .',
      arp: '. . 1 . . . 2 .',
      bass: 'r . f . r . f .',
      drums: 'k . . h t . . h',
      pad: true,
    },
    {
      chords: 'Bb C F Dm Bb C A A',
      lead: 'f5 - - g5 f5 - d5 - | e5 - - f5 g5 - c5 - | a5 - g5 f5 c5 - f5 - | a5 - - - f5 - d5 - | bb5 - a5 g5 f5 - d5 - | g5 - f5 e5 c5 - e5 - | a5 - - - g5 - e5 - | c#5 - - - a4 - . .',
      arp: '0 . 1 . 2 . 1 .',
      bass: 'r - f - o - f -',
      drums: 'k . h . s . h .',
      pad: true,
    },
  ],
};

const mine: Song = {
  bpm: 80,
  beats: 8,
  lead: 'bell',
  arp: 'pulse',
  bass: 'hard',
  space: 0.6,
  gain: 1.5,
  sections: [
    { chords: 'Cm Cm Ab G', arp: '0 . 2 . 1 . 2 .', bass: 'r - - - . . r .', drums: 'k . . . . . t .', pad: true },
    {
      chords: 'Cm Cm Ab G Cm Fm Ab G',
      lead: 'g4 - - - c5 - - - | eb5 - d5 - c5 - - - | c5 - - - eb5 - ab5 - | g5 - - - d5 - - - | g4 - - - c5 - d5 - | f5 - - eb5 c5 - - - | eb5 - - - c5 - ab4 - | b4 - - - - - . .',
      arp: '0 . 2 . 1 . 2 .',
      bass: 'r - - - . . r .',
      drums: 'k . . h . . t h',
      pad: true,
    },
  ],
};

const plateau: Song = {
  bpm: 138,
  beats: 8,
  lead: 'flute',
  arp: 'pulse',
  space: 0.3,
  gain: 0.62,
  sections: [
    {
      chords: 'D E C#m F#m D E A A',
      lead: 'f#5 - a5 - - b5 a5 - | g#5 - - e5 b4 - - - | e5 - g#5 - - a5 g#5 - | f#5 - - c#5 a4 - - - | d5 - f#5 - a5 - b5 - | b5 - - g#5 e5 - g#5 - | a5 - - - - - c#6 - | a5 - - - . . . .',
      arp: '0 1 2 3 4 3 2 1',
      bass: 'r - - r - - r -',
      drums: 'k . h k s . h .',
      pad: true,
    },
    {
      chords: 'F#m D A E F#m D E E',
      lead: 'c#6 - - b5 a5 - f#5 - | a5 - - f#5 d5 - - - | e5 - a5 - c#6 - b5 - | b5 - - - g#5 - e5 - | c#6 - - b5 a5 - c#6 - | d6 - - c#6 a5 - f#5 - | g#5 - b5 - e6 - - - | d6 - b5 - g#5 - e5 -',
      arp: '0 2 3 2 4 2 3 2',
      bass: 'r - r r f - r -',
      drums: 'k . h k s . h h',
      pad: true,
    },
  ],
};

const shrine: Song = {
  bpm: 88,
  beats: 6,
  lead: 'bell',
  arp: 'bell',
  space: 0.7,
  gain: 0.66,
  sections: [
    {
      chords: 'Emaj7 Amaj7 Emaj7 B C#m A F#m B',
      lead: 'g#5 - - b5 - - | c#6 - - g#5 - - | b5 - - g#5 e5 - | f#5 - - - . . | e5 - g#5 - c#6 - | b5 - a5 - e5 - | f#5 - a5 - c#6 - | b5 - - - f#5 -',
      arp: '0 1 2 3 2 1',
      bass: 'r - - - - -',
      pad: true,
    },
    {
      chords: 'C#m G#m A E F#m C#m A B',
      lead: 'c#6 - - b5 g#5 - | b5 - - g#5 d#5 - | c#6 - b5 - a5 - | g#5 - - - e5 - | a5 - - g#5 f#5 - | g#5 - - e5 c#5 - | e5 - a5 - c#6 - | b5 - - - . .',
      arp: '0 2 3 4 3 2',
      bass: 'r - - f - -',
      drums: 'k . . h . .',
      pad: true,
    },
  ],
};

const lake: Song = {
  bpm: 70,
  beats: 8,
  lead: 'flute',
  arp: 'bell',
  space: 0.75,
  gain: 0.62,
  sections: [
    {
      chords: 'Em C Am B Em G C B',
      lead: 'b4 - - - e5 - - - | g5 - - f#5 e5 - - - | c5 - - - e5 - a5 - | f#5 - - - d#5 - - - | b4 - - - g5 - - - | b5 - - a5 d5 - - - | e5 - - - g5 - e5 - | f#5 - - - - - . .',
      arp: '0 1 2 3 4 3 2 1',
      bass: 'r - - - - - - -',
      pad: true,
    },
    { chords: 'Em C G B', arp: '0 2 4 2 3 2 1 2', bass: 'r - - - f - - -', pad: true },
  ],
};

const aqualia: Song = {
  bpm: 84,
  beats: 6,
  lead: 'flute',
  arp: 'bell',
  space: 0.6,
  gain: 0.6,
  sections: [
    {
      chords: 'Fm Db Ab Eb Fm Bbm C C',
      lead: 'c5 - f5 - ab5 - | f5 - - - db5 - | c5 - eb5 - ab5 - | g5 - - - eb5 - | ab5 - g5 - f5 - | db5 - f5 - bb5 - | g5 - - - e5 - | c5 - - - . .',
      arp: '0 1 2 3 2 1',
      bass: 'r - - - - -',
      pad: true,
    },
    {
      chords: 'Db Eb Cm Fm Bbm Eb Ab C',
      lead: 'f5 - ab5 - db6 - | bb5 - g5 - eb5 - | g5 - - eb5 c5 - | f5 - - - ab5 - | bb5 - ab5 - f5 - | g5 - f5 - eb5 - | ab5 - - - c5 - | e5 - - - g5 -',
      arp: '0 2 3 4 3 2',
      bass: 'r - - f - -',
      drums: 'k . h . h .',
      pad: true,
    },
  ],
};

const forge: Song = {
  bpm: 132,
  beats: 8,
  lead: 'saw',
  arp: 'pulse',
  bass: 'hard',
  space: 0.2,
  gain: 1.15,
  sections: [
    {
      chords: 'Em F Em D Em F G B',
      lead: 'e5 - e5 f5 e5 - b4 - | c5 - - d5 c5 - a4 - | b4 - e5 - g5 - f5 e5 | d5 - - - a4 - - - | e5 - e5 g5 b5 - a5 g5 | a5 - - g5 f5 - c5 - | d5 - g5 - b5 - - - | a5 - f#5 - d#5 - b4 -',
      arp: '. 2 . 1 . 2 . 1',
      bass: 'r r . r r . r r',
      drums: 'k . h k s . k h',
      pad: true,
    },
    { chords: 'Em F Em F', arp: '0 1 2 1 3 1 2 1', bass: 'r r . r r . r r', drums: 'k . t k s . t t' },
  ],
};

const capital: Song = {
  bpm: 66,
  beats: 8,
  lead: 'bell',
  arp: 'flute',
  space: 0.7,
  gain: 0.68,
  sections: [
    {
      chords: 'Dm Bb Gm A Dm Bb Gm A',
      lead: 'a4 - d5 - e5 - f5 - | d5 - - f5 bb4 - - - | bb4 - d5 - g5 - - - | e5 - - - c#5 - - - | a4 - d5 - e5 - f5 - | f5 - - d5 bb4 - - - | g5 - f5 - d5 - bb4 - | a4 - - - . . . .',
      arp: '0 . . 1 . . 2 .',
      bass: 'r - - - - - - -',
      pad: true,
    },
  ],
};

const tower: Song = {
  bpm: 112,
  beats: 8,
  lead: 'saw',
  arp: 'pulse',
  bass: 'hard',
  space: 0.45,
  gain: 1.5,
  sections: [
    { chords: 'Dm Dm Eb Dm', arp: '0 2 3 2 1 2 3 2', bass: 'r . . r . . r .', drums: 'k . . k . . h .', pad: true },
    {
      chords: 'Dm Dm Eb Eb Dm Bb Gm A',
      lead: 'd5 - - - f5 - e5 - | d5 - a4 - - - . . | eb5 - - - g5 - f5 - | eb5 - bb4 - - - . . | a5 - - g5 f5 - d5 - | f5 - - d5 bb4 - d5 - | g5 - - f5 d5 - bb4 - | c#5 - - - e5 - - -',
      arp: '0 2 3 2 1 2 3 2',
      bass: 'r . . r . . r .',
      drums: 'k . h k s . h .',
      pad: true,
    },
  ],
};

const BOSS_A = 'a4 a4 c5 a4 e5 - d5 c5 | b4 - c5 - a4 - e4 - | f4 a4 c5 f5 e5 - c5 - | d5 - b4 - g4 - b4 d5 | a5 - e5 a5 g5 e5 d5 e5 | c5 - d5 - e5 - - - | f5 - e5 d5 a5 - f5 - | e5 - g#4 b4 e5 - - -';
const boss: Song = {
  bpm: 160,
  beats: 8,
  lead: 'saw',
  arp: 'pulse',
  bass: 'hard',
  space: 0.18,
  gain: 1.1,
  sections: [
    { chords: 'Am Am F G Am Am Dm E', lead: BOSS_A, arp: '0 . 2 . 1 . 2 .', bass: 'r r o r r r o r', drums: 'k h s h k k s h', pad: true },
    {
      chords: 'F G C Am Dm G E E',
      lead: 'a5 - - g5 f5 - c5 - | b5 - - a5 g5 - d5 - | e5 - g5 - c6 - - b5 | a5 - - - e5 - - - | f5 - a5 - d6 - c6 a5 | b5 - g5 - d5 - g5 - | g#5 - - - b5 - - - | e5 d5 c5 b4 g#4 - e4 -',
      arp: '0 1 2 3 2 1 2 3',
      bass: 'r r o r f f o f',
      drums: 'k h s h k k s s',
      pad: true,
    },
  ],
};

const duel: Song = {
  bpm: 146,
  beats: 8,
  lead: 'pulse',
  arp: 'pulse',
  bass: 'hard',
  space: 0.3,
  gain: 1.15,
  sections: [
    {
      chords: 'Em C D Bm Em C Am B',
      lead: 'b4 e5 - f#5 g5 - f#5 e5 | g5 - - e5 c5 - - - | f#5 - - d5 a4 - d5 - | f#5 - e5 - d5 - b4 - | b5 - - a5 g5 - e5 - | e5 - g5 - c6 - b5 - | a5 - - e5 c5 - e5 - | f#5 - - - d#5 - - -',
      arp: '0 2 1 2 3 2 1 2',
      bass: 'r . r r . r r .',
      drums: 'k h . k s . k h',
      pad: true,
    },
    { chords: 'C D Em Em C D B B', lead: 'e5 - g5 - - - e5 - | f#5 - a5 - - - f#5 - | g5 - - f#5 e5 - b4 - | e5 - - - - - . . | c6 - - b5 g5 - e5 - | a5 - - f#5 d5 - a5 - | b5 - - - f#5 - - - | d#5 - f#5 - b5 - a5 -', arp: '0 1 2 3 4 3 2 1', bass: 'r - r - f - r -', drums: 'k . h . s . h h', pad: true },
  ],
};

const finale: Song = {
  bpm: 168,
  beats: 8,
  lead: 'saw',
  arp: 'pulse',
  bass: 'hard',
  space: 0.25,
  gain: 1.1,
  sections: [
    {
      chords: 'Dm Bb C A Dm Bb Gm A',
      lead: 'a4 - d5 - e5 - f5 - | f5 - - d5 bb4 - d5 - | e5 - - g5 c5 - e5 - | c#5 - e5 - a5 - - - | a5 - d5 - e5 - f5 - | bb5 - - a5 f5 - d5 - | g5 - f5 - d5 - bb4 - | a4 - c#5 - e5 - . .',
      arp: '0 2 3 2 1 2 3 2',
      bass: 'r r o r r r o r',
      drums: 'k h s h k k s h',
      pad: true,
    },
    // The Lumina theme breaks through in the major.
    { chords: 'D A Bm G D A G A', lead: LUMINA_A, arp: '0 1 2 3 4 3 2 1', bass: 'r r o r f f o f', drums: 'k h s h k h s h', pad: true },
    { chords: 'Bm G D A Bm G Em A', lead: LUMINA_B, arp: '0 2 3 4 5 4 3 2', bass: 'r r o r f f o f', drums: 'k h s h k k s s', pad: true },
  ],
};

const ending: Song = { ...title, bpm: 78, gain: 0.68, space: 0.5, sections: [...title.sections.slice(1), { chords: 'G A D D', lead: 'b4 - d5 - g5 - - - | a5 - g5 - e5 - c#5 - | d5 - - - - - - - | - - - - . . . .', arp: '0 1 2 3 4 3 2 1', bass: 'r - - - - - - -', pad: true }] };

export const SONGS = { title, village, villageNight, forest, forestDeep, road, dorm, mine, plateau, shrine, lake, aqualia, forge, capital, tower, boss, duel, finale, ending } satisfies Record<string, Song>;

export type SongId = keyof typeof SONGS;

/** Which song a room plays. Most backgrounds have a song of the same name. */
export function songForRoom(room: { bg: string; area: string }): SongId {
  if (room.area === 'shrine') return 'shrine';
  return room.bg in SONGS ? (room.bg as SongId) : 'village';
}

/** Which song a boss fight plays. */
export function songForBoss(boss: string): SongId {
  if (boss === 'kai' || boss === 'nox') return 'duel';
  return boss === 'noxgiant' ? 'finale' : 'boss';
}
