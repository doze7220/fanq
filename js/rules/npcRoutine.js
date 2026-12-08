/**
 * 責務: NPC の一日の予定：HP とこの時間帯に食べたかから行き先（なし・ダイナー・モーテル）を決め、うろつくか入口まで歩くかを1回分進め、着いたら食べる・寝る。縄張り持ちが縄張りの外にいれば縄張りへ道のりで戻る。
 * この時間帯に食べたか・食べる・寝るは living.js、道のりは townPath.js、うろつきは npcWander.js、縄張り（中か・戻る行き先）は territory.js に任せる。
 */
import { LIVING, NPC, TERRITORY } from '../tuning.js';
import { PLACE_STATUS, PLACES, dinerStatus, startEating, startSleeping } from './living.js';
import { createWander, stopWander, updateWander } from './npcWander.js';
import { findPath, stepAlongPath } from './townPath.js';
import { homeTile, mustReturnToTerritory, territoryOf } from './territory.js';

/*
 * 【行き先（場所）を足すときの書き足す所】
 *  - js/rules/npcRoutine.js の routineGoal（行き先を決める）と stepRoutine の着いたあとの分岐（goal が diner なら startEating・motel なら startSleeping）
 *  - 場所を足す手順の全体は js/rules/living.js 先頭のコメント
 *
 * 街の引数 town は Town のうち map・rng・candidates・clock・exchange・territories だけを使う。
 */

/**
 * 入口に向かう用事。
 * @typedef {Object} Errand
 * @property {string} place 向かう建物（PLACES の値）
 * @property {({ x: number, y: number }[]|null)} path 入口までの道のり（足元の点の列）。求めていない・求め直すときは null
 * @property {number} walkMs この用事で歩いた時間（ミリ秒）。LIVING.errandMaxMs を超えるとその場でいなくなる
 */

/**
 * 縄張り持ちが縄張りへ戻っている途中。
 * @typedef {Object} Homing
 * @property {({ x: number, y: number }[]|null)} path 縄張りへの道のり（足元の点の列）。求めていない・求め直すときは null
 * @property {number} walkMs この道のりで歩いた時間（ミリ秒）。TERRITORY.homeMaxMs を超えたら道のりを諦める
 * @property {number} waitMs 求め直すまでの待ち時間（ミリ秒）。0 より大きい間はふだんのうろつきで待つ
 */

/**
 * 予定の項目を NPC に足す。createTown が NPC に呼ぶ（乱数は引かない）。
 * @param {object} npc NPC（errand・homing を足す）
 * @returns {void}
 */
export function equipRoutine(npc) {
  npc.errand = null;
  npc.homing = null;
}

/**
 * NPC の今の行き先を決める（時間帯は見ない）。次の順で決める:
 *  1. HP が最大HP × LIVING.npcSleepHpRatio 未満で、モーテルの入口があれば motel。
 *  2. そうでなく、この時間帯にまだ食べていない（dinerStatus が open）で、ダイナーの入口があり、
 *     HP が最大HP × LIVING.npcHungryHpRatio 未満なら diner。
 *     1 で HP が足りないのにモーテルの入口が無いときも、ここに進む（HP は npcHungryHpRatio 未満でもあるので、入口があれば diner）。
 *  3. それ以外（HP が足りている・もう食べた）は null。
 * @param {import('./town.js').Town} town 街（map・clock を使う）
 * @param {{ hp: number, stats: { maxHp: number }, lastAteStamp: (number|null) }} npc NPC
 * @returns {(string|null)} PLACES の値、行き先が無ければ null
 */
export function routineGoal(town, npc) {
  if (npc.hp < npc.stats.maxHp * LIVING.npcSleepHpRatio && town.map.entrances.motel) return PLACES.motel;
  if (
    dinerStatus(npc, town.clock) === PLACE_STATUS.open &&
    town.map.entrances.diner &&
    npc.hp < npc.stats.maxHp * LIVING.npcHungryHpRatio
  ) {
    return PLACES.diner;
  }
  return null;
}

/**
 * NPC の予定を1回分進める。stepTown が、いない人・近づいている途中・やり取りの途中でない NPC について呼ぶ。
 * 手順:
 *  1. routineGoal で行き先を決める。null なら errand を null にして、次で終わり。
 *     - 縄張り持ちが縄張りの外にいる（mustReturnToTerritory）なら stepHoming で縄張りへ道のりで戻る。
 *     - そうでなければ、homing が残っていれば null にしてうろつきを作り直し（戻る前の古い行き先へ歩き出さないため）、
 *       wanderOptions の候補で updateWander（縄張り持ちは縄張りの中、歩き回る NPC はねぐらと街全体）。
 *     行き先があるときは homing を null にして、2 以降（食事・宿には縄張りの外でも行く）。
 *  2. errand が無いか行き先が違うなら、errand = { place: 行き先, path: null, walkMs: 0 } にする。
 *  3. errand.path が null なら findPath で入口までの道のりを求める（道のりが無ければ入口の点へまっすぐ向かう1点だけの道のり）。
 *  4. stepAlongPath で NPC.walkSpeed で歩き、errand.walkMs に dt を足す。
 *  5. 着いた、または errand.walkMs が LIVING.errandMaxMs を超えたら、errand を null にして、diner なら startEating、motel なら startSleeping。
 *     一定時間内に着けないときは、その場でいなくなる（戻るときは入口から出てくるので、詰まった場所に残らない）。
 * 呼ぶ場面の対応: やり取りの途中は holdRoutine、近づいている途中は forgetPath、いない状態から戻った NPC には resetRoutine（stepTown が呼ぶ）。
 * @param {import('./town.js').Town} town 街（map・rng・candidates・clock・exchange・territories を使う）
 * @param {object} npc 進める NPC（書き換える）
 * @param {number} dt 経過時間（ミリ秒）
 * @returns {void}
 */
export function stepRoutine(town, npc, dt) {
  const goal = routineGoal(town, npc);
  if (goal === null) {
    npc.errand = null;
    if (mustReturnToTerritory(town, npc)) {
      stepHoming(town, npc, dt);
      return;
    }
    if (npc.homing) {
      npc.homing = null;
      npc.wander = createWander();
    }
    const options = wanderOptions(town, npc);
    updateWander(town.map, npc, town.rng, dt, options.candidates, options);
    return;
  }
  npc.homing = null;
  if (!npc.errand || npc.errand.place !== goal) npc.errand = { place: goal, path: null, walkMs: 0 };
  const errand = npc.errand;
  const entrance = town.map.entrances[goal];
  if (errand.path === null) {
    errand.path = findPath(town.map, npc.x, npc.y, entrance.col, entrance.row) ?? [{ x: entrance.x, y: entrance.y }];
  }
  const arrived = stepAlongPath(town.map, npc, errand.path, NPC.walkSpeed, dt);
  errand.walkMs += dt;
  if (arrived || errand.walkMs > LIVING.errandMaxMs) {
    npc.errand = null;
    if (goal === PLACES.diner) startEating(town, npc);
    else if (goal === PLACES.motel) startSleeping(town, npc);
  }
}

/**
 * うろつきの行き先の候補を決める（縄張りは territoryOf で読むだけ）。縄張り持ちは縄張りの spots だけ。
 * 歩き回る NPC は town.candidates を候補にし、ねぐらの spots を home・TERRITORY.homeRatio を割合にして渡す。
 * 縄張りが無い NPC（手で作った NPC）は town.candidates だけ。
 * @param {import('./town.js').Town} town 街（candidates・territories を使う）
 * @param {object} npc NPC
 * @returns {{ candidates: { x: number, y: number }[], home?: { x: number, y: number }[], homeRatio?: number }} updateWander に渡す候補と options
 */
function wanderOptions(town, npc) {
  const territory = territoryOf(town, npc);
  if (!territory) return { candidates: town.candidates };
  if (npc.territory.keeper) return { candidates: territory.spots };
  return { candidates: town.candidates, home: territory.spots, homeRatio: TERRITORY.homeRatio };
}

/**
 * 縄張りの外にいる縄張り持ちを、縄張りへ戻す1回分。乱数は戻る行き先では引かず、待つ間のうろつきだけが引く。
 *  1. homing が無ければ { path: null, walkMs: 0, waitMs: 0 } を作る。
 *  2. waitMs > 0 なら dt を引き、縄張りの spots を候補にうろつく。
 *  3. path が null なら homeTile のマスへ findPath で道のりを求め（walkMs を 0 に）、無ければ waitMs = TERRITORY.homeRetryMs にしてうろつく。
 *  4. stepAlongPath で NPC.walkSpeed で歩き、walkMs に dt を足す。着いたら path を null。
 *     walkMs が TERRITORY.homeMaxMs を超えたら path を null・waitMs = TERRITORY.homeRetryMs（止められ続けても詰まり続けない）。
 * 縄張りの四角に入ったら、次のティックから mustReturnToTerritory が偽になりふだんのうろつきに戻る。
 * @param {import('./town.js').Town} town 街（map・rng・territories を使う）
 * @param {object} npc 縄張り持ちの NPC（書き換える）
 * @param {number} dt 経過時間（ミリ秒）
 * @returns {void}
 */
function stepHoming(town, npc, dt) {
  if (!npc.homing) npc.homing = { path: null, walkMs: 0, waitMs: 0 };
  const homing = npc.homing;
  const spots = territoryOf(town, npc).spots;
  if (homing.waitMs > 0) {
    homing.waitMs -= dt;
    updateWander(town.map, npc, town.rng, dt, spots);
    return;
  }
  if (homing.path === null) {
    const tile = homeTile(town, npc);
    homing.path = findPath(town.map, npc.x, npc.y, tile.col, tile.row);
    homing.walkMs = 0;
    if (homing.path === null) {
      homing.waitMs = TERRITORY.homeRetryMs;
      updateWander(town.map, npc, town.rng, dt, spots);
      return;
    }
  }
  const arrived = stepAlongPath(town.map, npc, homing.path, NPC.walkSpeed, dt);
  homing.walkMs += dt;
  if (arrived) {
    homing.path = null;
  } else if (homing.walkMs > TERRITORY.homeMaxMs) {
    homing.path = null;
    homing.waitMs = TERRITORY.homeRetryMs;
  }
}

/**
 * やり取りの途中の NPC を止める。stepTown が、stepRoutine の代わりに毎ティック呼ぶ。
 * うろつきを止め、用事があれば道のりを null にする（やり取りの後に今の位置から求め直す。歩いた時間は増やさない）。
 * 縄張りへ戻る道のり（homing）があれば、その道のりも null にする。
 * @param {object} map 街の地図
 * @param {object} npc 止める NPC（書き換える）
 * @param {number} dt 経過時間（ミリ秒）
 * @returns {void}
 */
export function holdRoutine(map, npc, dt) {
  stopWander(map, npc, dt);
  if (npc.errand) npc.errand.path = null;
  if (npc.homing) npc.homing.path = null;
}

/**
 * 近づいている途中の NPC の道のりを忘れる。stepTown が、近づきの間は毎ティック呼ぶ
 * （歩きは stepExchange の近づきが行い、道のりから外れるので、終わった後に求め直す）。
 * 縄張りへ戻る道のり（homing）があれば、その道のりも null にする。
 * @param {object} npc NPC（書き換える）
 * @returns {void}
 */
export function forgetPath(npc) {
  if (npc.errand) npc.errand.path = null;
  if (npc.homing) npc.homing.path = null;
}

/**
 * いない状態から戻った NPC の予定を初期に戻す（うろつきを作り直し、用事を無くし、縄張りへ戻る途中（homing）も無くす）。
 * stepTown が returnDuePeople の戻った NPC に呼ぶ。戻ったあとは予定どおりに動く。
 * @param {object} npc 戻った NPC（書き換える）
 * @returns {void}
 */
export function resetRoutine(npc) {
  npc.wander = createWander();
  npc.errand = null;
  npc.homing = null;
}
