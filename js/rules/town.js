/**
 * 責務: 街の状態（地図・乱数・人の配列・プレイヤー）の作成と、1ティック分の進行。
 * 描画・入力・oz に依存せず、歩きは people.js、NPC のうろつきは npcWander.js、乱数は rng.js に任せる。
 */
import { NPC, PERSON } from '../tuning.js';
import { createRng } from './rng.js';
import { TOWN_MAP } from './townMap.js';
import { createPerson, walkPerson } from './people.js';
import { createWander, updateWander, standCandidates } from './npcWander.js';

/**
 * 街の状態。シーンはこれを読んで描き、stepTown に入力を渡して進める。
 * @typedef {object} Town
 * @property {object} map 街の地図（parseTownMap の結果）
 * @property {{ next: function(): number, int: function(number): number, range: function(number, number): number }} rng 街の乱数
 * @property {Array<import('./people.js').Person & { wander?: import('./npcWander.js').Wander }>} people 全員の配列（プレイヤーが先頭）
 * @property {import('./people.js').Person} player プレイヤー（people[0] と同じオブジェクト。id 0・look 0）
 * @property {{ x: number, y: number }[]} candidates NPC の行き先の候補（standCandidates の結果。作るときに1回だけ求める）
 */

/**
 * 街の状態を作る。プレイヤーは map.playerStart に置き、NPC は candidates から rng で引いた位置に置く（look・id は 1〜npcCount）。
 * @param {{ seed: number, npcCount?: number, map?: object }} init 乱数の種・NPC の人数（省略は NPC.count）・地図（省略は本番の地図）
 * @returns {Town} 作った街の状態
 */
export function createTown({ seed, npcCount = NPC.count, map = TOWN_MAP }) {
  const rng = createRng(seed);
  const candidates = standCandidates(map);
  const player = createPerson({ id: 0, x: map.playerStart.x, y: map.playerStart.y, look: 0 });
  const people = [player];
  for (let i = 1; i <= npcCount; i += 1) {
    const spot = candidates[rng.int(candidates.length)];
    const npc = createPerson({ id: i, x: spot.x, y: spot.y, look: i });
    npc.wander = createWander();
    people.push(npc);
  }
  return { map, rng, people, player, candidates };
}

/**
 * 街を1ティック進める。プレイヤーを入力の向きに PERSON.walkSpeed で歩かせ、NPC を順に updateWander で進める。
 * @param {Town} town 街の状態（書き換える）
 * @param {{ x: number, y: number }} input 歩く向き（各 -1・0・1。keymap.js の moveInput の結果）
 * @param {number} dt 経過時間（ミリ秒）
 * @returns {void}
 */
export function stepTown(town, input, dt) {
  walkPerson(town.map, town.player, input.x, input.y, PERSON.walkSpeed, dt);
  for (const person of town.people) {
    if (person === town.player) continue;
    updateWander(town.map, person, town.rng, dt, town.candidates);
  }
}
