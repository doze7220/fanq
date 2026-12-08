/**
 * 責務: NPC のうろつき（行き先を選んで歩き、着いたら止まり、止められたら選び直す）の状態と1回分の進行。
 * 立てるかは js/rules/walkable.js の canStand、歩きは js/rules/people.js の walkPerson、乱数は渡された rng に任せる。
 */
import { NPC } from '../tuning.js';
import { canStand } from './walkable.js';
import { walkPerson } from './people.js';

/**
 * うろつきの状態。NPC の人のオブジェクトの wander に持たせる。
 * @typedef {object} Wander
 * @property {'rest'|'walk'} mode 止まっている（rest）か、行き先へ歩いている（walk）か
 * @property {{ x: number, y: number }|null} target 行き先の足元の点（walk のとき）
 * @property {number} restLeft 止まっている残りの時間（ミリ秒）
 * @property {number} walkTime 今の行き先へ歩いた時間（ミリ秒）
 * @property {number} blockedTime 歩きが止められ続けた時間（ミリ秒）
 */

/**
 * うろつきの行き先の選び方の指定（省略できる）。
 * @typedef {object} WanderOptions
 * @property {{ x: number, y: number }[]|null} [home] ねぐら（行き先を優先して選ぶ点の一覧）。null・空・省略なら使わない
 * @property {number} [homeRatio] 行き先を home から選ぶ割合（0〜1）。省略は 0 と同じ（ただし home があれば next() は1回引く）
 */

/**
 * うろつきの状態を作る。始めは止まっていて、残り時間 0（最初のティックで行き先を選ぶ）。
 * @returns {Wander} 作った状態
 */
export function createWander() {
  return { mode: 'rest', target: null, restLeft: 0, walkTime: 0, blockedTime: 0 };
}

/**
 * 各マスの下辺の中央の点のうち、人が立てるもの（canStand が真）の一覧を返す。街を作るときに1回だけ求める。
 * 通れるかは canStand だけで決め、ここで記号の表を見ない。
 * @param {{ cols: number, rows: number, tileDots: number, widthDots: number, heightDots: number, isSolidTile: function(number, number): boolean }} map 街の地図
 * @returns {{ x: number, y: number }[]} 足元の点の一覧
 */
export function standCandidates(map) {
  const list = [];
  for (let row = 0; row < map.rows; row += 1) {
    for (let col = 0; col < map.cols; col += 1) {
      const x = col * map.tileDots + map.tileDots / 2;
      const y = (row + 1) * map.tileDots;
      if (canStand(map, x, y)) list.push({ x, y });
    }
  }
  return list;
}

/**
 * (x0, y0) から (x1, y1) までの線の上を NPC.lineCheckDots ごとに canStand で確かめ、まっすぐ歩いて通れるかを返す。
 * @param {object} map 街の地図
 * @param {number} x0 始点のx
 * @param {number} y0 始点のy
 * @param {number} x1 終点のx
 * @param {number} y1 終点のy
 * @returns {boolean} 線の上がすべて立てるなら真
 */
function lineClear(map, x0, y0, x1, y1) {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.ceil(dist / NPC.lineCheckDots);
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps;
    if (!canStand(map, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)) return false;
  }
  return true;
}

/**
 * 候補から行き先を選び、歩く状態にする。まっすぐ通れるものを NPC.pickTries 回まで引き直して選び、
 * 見つからなければ最後に引いたものにする。
 * 候補が空なら歩かず、行き先なしで rest にして止まる時間を rng.range で1回引く。
 * 乱数の引き方：home が null でも空でもないときだけ、最初に rng.next() を1回引き、homeRatio より小さければ
 * home を、そうでなければ candidates を候補にする。その後は候補から int で選ぶ（home が無ければ next() は引かない）。
 * @param {object} map 街の地図
 * @param {import('./people.js').Person & { wander: Wander }} person 行き先を選ぶ NPC
 * @param {{ next: function(): number, int: function(number): number, range: function(number, number): number }} rng 乱数
 * @param {{ x: number, y: number }[]} allCandidates 行き先の候補（standCandidates の結果など）
 * @param {WanderOptions} options home と homeRatio
 * @returns {void}
 */
function pickTarget(map, person, rng, allCandidates, options) {
  const w = person.wander;
  const home = options.home ?? null;
  let candidates = allCandidates;
  if (home !== null && home.length > 0 && rng.next() < options.homeRatio) candidates = home;
  if (candidates.length === 0) {
    w.mode = 'rest';
    w.target = null;
    w.restLeft = rng.range(NPC.restMinMs, NPC.restMaxMs);
    return;
  }
  let chosen = null;
  for (let i = 0; i < NPC.pickTries; i += 1) {
    chosen = candidates[rng.int(candidates.length)];
    if (lineClear(map, person.x, person.y, chosen.x, chosen.y)) break;
  }
  w.mode = 'walk';
  w.target = { x: chosen.x, y: chosen.y };
  w.walkTime = 0;
  w.blockedTime = 0;
}

/**
 * 軸ごとの差から歩く向き（-1・0・1）を決める。差が NPC.arriveDots より大きければその向き。
 * @param {number} diff 行き先 − 今の位置
 * @returns {number} 向き
 */
function axisDir(diff) {
  if (diff > NPC.arriveDots) return 1;
  if (diff < -NPC.arriveDots) return -1;
  return 0;
}

/**
 * NPC のうろつきを1回分進める。
 * rest: restLeft を dt だけ減らし、0 以下で行き先を選んで walk へ。
 * walk: 行き先へ walkPerson で歩く。両軸とも arriveDots 以内なら着いたとして rest（止まる時間は rng で restMinMs〜restMaxMs）。
 * 止められ続けた時間が stuckMs を超えたら、または歩いた時間が maxWalkMs を超えたら、行き先を選び直す。
 * 乱数の引き方：home を渡さなければ next() は引かない。home が空でなければ、行き先を選ぶたびに next() を1回引き、その後は候補から int で選ぶ。
 * @param {object} map 街の地図
 * @param {import('./people.js').Person & { wander: Wander }} person 進める NPC（書き換える）
 * @param {{ next: function(): number, int: function(number): number, range: function(number, number): number }} rng 乱数（js/rules/rng.js の createRng）
 * @param {number} dt 経過時間（ミリ秒）
 * @param {{ x: number, y: number }[]} candidates 行き先の候補（standCandidates の結果）
 * @param {WanderOptions} [options] ねぐらの指定（省略は home なし）
 * @returns {void}
 */
export function updateWander(map, person, rng, dt, candidates, options = {}) {
  const w = person.wander;
  if (w.mode === 'rest') {
    walkPerson(map, person, 0, 0, NPC.walkSpeed, dt);
    w.restLeft -= dt;
    if (w.restLeft <= 0) pickTarget(map, person, rng, candidates, options);
    return;
  }
  const dirX = axisDir(w.target.x - person.x);
  const dirY = axisDir(w.target.y - person.y);
  if (dirX === 0 && dirY === 0) {
    walkPerson(map, person, 0, 0, NPC.walkSpeed, dt);
    w.mode = 'rest';
    w.target = null;
    w.restLeft = rng.range(NPC.restMinMs, NPC.restMaxMs);
    return;
  }
  const r = walkPerson(map, person, dirX, dirY, NPC.walkSpeed, dt);
  w.walkTime += dt;
  w.blockedTime = r.blocked ? w.blockedTime + dt : 0;
  if (w.blockedTime > NPC.stuckMs || w.walkTime > NPC.maxWalkMs) {
    pickTarget(map, person, rng, candidates, options);
  }
}

/**
 * NPC のうろつきを止める。その場で止まり（moving を偽）、うろつきの状態を行き先なし・止まる残り時間 0 にする。
 * やり取りなどでうろつきを止めている間、毎ティック updateWander の代わりに呼ぶ。
 * 止めるのをやめた後の最初の updateWander で行き先を選び直す。乱数は引かない。
 * @param {object} map 街の地図
 * @param {import('./people.js').Person & { wander: Wander }} person 止める NPC（書き換える）
 * @param {number} dt 経過時間（ミリ秒）
 * @returns {void}
 */
export function stopWander(map, person, dt) {
  walkPerson(map, person, 0, 0, NPC.walkSpeed, dt);
  const w = person.wander;
  w.mode = 'rest';
  w.target = null;
  w.restLeft = 0;
  w.walkTime = 0;
  w.blockedTime = 0;
}
