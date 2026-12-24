// Where each room sits on the map screen, and what to do next. Pure data: unit tested.
import type { SaveData } from '../progress';

/** Cells are about 20 tiles wide and 17 high; the village is in the middle right, west is left. */
export const MAP_W = 45;
export const MAP_H = 13;
export const MAP_CELLS: Record<string, [x: number, y: number, w: number, h: number]> = {
  shrine2: [7, 1, 3, 1],
  shrine3: [10, 1, 4, 1],
  shrine4: [14, 0, 2, 2],
  shrine5: [16, 0, 3, 1],
  shrine1: [7, 2, 2, 2],
  plateau3: [6, 4, 3, 1],
  plateau2: [9, 4, 4, 1],
  plateau1: [13, 4, 4, 1],
  dorm: [17, 4, 4, 2],
  road2: [21, 5, 4, 1],
  road1: [25, 5, 4, 1],
  village: [29, 5, 3, 1],
  forest1: [32, 5, 4, 1],
  forest2: [36, 5, 4, 1],
  forest3: [40, 5, 2, 1],
  forestBoss: [42, 5, 2, 1],
  echo: [31, 7, 2, 1],
  mine5: [24, 6, 4, 1],
  mineBoss: [28, 6, 2, 1],
  mine1: [17, 8, 4, 1],
  mine2: [21, 7, 2, 2],
  mineQueen: [23, 7, 2, 1],
  mine3: [23, 8, 3, 1],
  lake1: [17, 10, 4, 1],
  lake2: [21, 10, 3, 1],
  aqualia1: [25, 10, 4, 1],
  aqualia2: [29, 9, 2, 2],
  aqualia3: [31, 9, 2, 1],
  aqualia4: [33, 9, 5, 1],
  aqualiaBoss: [38, 9, 3, 1],
  forge1: [22, 12, 4, 1],
  forge2: [26, 11, 2, 2],
  forge3: [28, 11, 4, 1],
  forge4: [32, 11, 2, 1],
  forgeBoss: [34, 11, 3, 1],
  forgeDuel: [37, 11, 2, 1],
  capital: [0, 11, 4, 1],
  tower1: [4, 10, 2, 2],
  tower2: [4, 8, 2, 2],
  tower3: [4, 7, 4, 1],
  tower4: [8, 6, 2, 2],
  towerGate: [8, 5, 2, 1],
  towerTop: [10, 5, 2, 1],
  towerTop2: [12, 5, 2, 1],
};

/** Rooms drawn as another one (the village at night is still the village). */
export const mapRoom = (id: string): string => (id === 'villageNight' ? 'village' : id);

export const AREA_COLORS: Record<string, number> = {
  haruna: 0xd89a50,
  forest: 0x3f9a58,
  road: 0xa8a050,
  dorm: 0x9a7a90,
  mine: 0x7a7a8c,
  plateau: 0x5aa8d8,
  shrine: 0xb8c4e8,
  lake: 0x3a78a8,
  aqualia: 0x2fa89a,
  forge: 0xc8502e,
  capital: 0x8a8a96,
  tower: 0x7a4ab0,
  echo: 0x5a4a9a,
};

/** The next step of the story, in a sentence. */
export function objective(s: SaveData): string {
  const f = s.flags;
  if (f.boss_noxgiant) {
    if (f.rushClear) return '旅は終わった。残る灯や宝箱を探そう';
    return '灯台のとなりにできた、ハルナ村の暗い扉を調べる';
  }
  if (f.boss_nox) return '虚の塔の頂で、ノクスとの決着をつける';
  if (f.ch6) return '王都ルミエの東、虚の塔を登る';
  if (f.ch5) return '村の人たちと話し、心が決まったら長老エルダのところへ';
  if (f.boss_ignia) return '竜の炉の奥で、カイと向き合う';
  if (f.boss_levia) return '湖底の門の、ひびの入った壁を灯爆で壊し、竜の炉へ';
  if (f.boss_captain) return 'アクアリアの奥「深淵」へ。光の格子は灯渡りで抜けられる';
  if (f.boss_tempest) return f.gate_dorm ? 'ドルムの暗い扉から地底湖を抜け、沈んだ都アクアリアへ' : 'ドルムの崖の上から、壁のくぼみの灯の玉を灯弾で撃つ';
  if (f.boss_golem) return s.abilities.bolt ? '天の祠の屋上を目指す' : 'ドルムの崖の上（二段ジャンプ）から風の高原へ。その先の天の祠を目指す';
  if (f.boss_rockqueen) return '二段ジャンプで「女王の巣」の天井の穴から、石の心臓の上層へ';
  if (f.ch1) return '街道を西へ。鉱山町ドルムの坑道「石の心臓」で欠片を探す';
  if (f.metGaren) return '影喰い狼を倒す';
  if (f.talkedElder) return 'ささやきの森の最奥で、師匠ガレンを探す';
  return '長老エルダに話を聞く';
}
