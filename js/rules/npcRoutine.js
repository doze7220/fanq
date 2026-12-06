/**
 * 責務: NPC の一日の予定：時間帯と HP から行き先（なし・ダイナー・モーテル）を決め、うろつくか入口まで歩くかを1回分進め、着いたら食べる・寝る。
 * 時刻は clock.js、食べる・寝るは living.js、道のりは townPath.js、うろつきは npcWander.js に任せる。
 */
import { LIVING, NPC } from '../tuning.js';
import { PERIODS, periodOf } from './clock.js';
import { PLACE_STATUS, PLACES, dinerStatus, startEating, startSleeping } from './living.js';
import { createWander, stopWander, updateWander } from './npcWander.js';
import { findPath, stepAlongPath } from './townPath.js';

/*
 * 【行き先（場所）や時間帯を足すときの書き足す所】
 *  - js/rules/npcRoutine.js の routineGoal（行き先を決める）と stepRoutine の着いたあとの分岐（goal が diner なら startEating・motel なら startSleeping）
 *  - 場所を足す手順の全体は js/rules/living.js 先頭のコメント、時間帯は js/rules/clock.js 先頭のコメント
 *
 * 街の引数 town は Town のうち map・rng・candidates・clock・exchange だけを使う。
 */

/**
 * 入口に向かう用事。
 * @typedef {Object} Errand
 * @property {string} place 向かう建物（PLACES の値）
 * @property {({ x: number, y: number }[]|null)} path 入口までの道のり（足元の点の列）。求めていない・求め直すときは null
 * @property {number} walkMs この用事で歩いた時間（ミリ秒）。LIVING.errandMaxMs を超えるとその場でいなくなる
 */

/**
 * 予定の項目を NPC に足す。createTown が NPC に呼ぶ（乱数は引かない）。
 * @param {object} npc NPC（errand を足す）
 * @returns {void}
 */
export function equipRoutine(npc) {
  npc.errand = null;
}

/**
 * NPC の今の行き先を決める。
 * 夜でモーテルの入口があれば motel（夜はダイナーに行かず、寝ることを優先する）。
 * 昼・夕でダイナーが開いていて（まだ食べていない）、入口があり、HP が最大HP × LIVING.npcHungryHpRatio 未満なら diner。
 * それ以外（朝・HP が足りている・もう食べた）は null。
 * @param {import('./town.js').Town} town 街（map・clock を使う）
 * @param {{ hp: number, stats: { maxHp: number }, lastAteStamp: (number|null) }} npc NPC
 * @returns {(string|null)} PLACES の値、行き先が無ければ null
 */
export function routineGoal(town, npc) {
  const period = periodOf(town.clock);
  if (period === PERIODS.night) return town.map.entrances.motel ? PLACES.motel : null;
  if (
    (period === PERIODS.noon || period === PERIODS.evening) &&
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
 *  1. routineGoal で行き先を決める。null なら errand を null にして updateWander（01-02 のうろつき）で終わり。
 *  2. errand が無いか行き先が違うなら、errand = { place: 行き先, path: null, walkMs: 0 } にする。
 *  3. errand.path が null なら findPath で入口までの道のりを求める（道のりが無ければ入口の点へまっすぐ向かう1点だけの道のり）。
 *  4. stepAlongPath で NPC.walkSpeed で歩き、errand.walkMs に dt を足す。
 *  5. 着いた、または errand.walkMs が LIVING.errandMaxMs を超えたら、errand を null にして、diner なら startEating、motel なら startSleeping。
 *     一定時間内に着けないときは、その場でいなくなる（戻るときは入口から出てくるので、詰まった場所に残らない）。
 * 呼ぶ場面の対応: やり取りの途中は holdRoutine、近づいている途中は forgetPath、いない状態から戻った NPC には resetRoutine（stepTown が呼ぶ）。
 * @param {import('./town.js').Town} town 街（map・rng・candidates・clock・exchange を使う）
 * @param {object} npc 進める NPC（書き換える）
 * @param {number} dt 経過時間（ミリ秒）
 * @returns {void}
 */
export function stepRoutine(town, npc, dt) {
  const goal = routineGoal(town, npc);
  if (goal === null) {
    npc.errand = null;
    updateWander(town.map, npc, town.rng, dt, town.candidates);
    return;
  }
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
 * やり取りの途中の NPC を止める。stepTown が、stepRoutine の代わりに毎ティック呼ぶ。
 * うろつきを止め、用事があれば道のりを null にする（やり取りの後に今の位置から求め直す。歩いた時間は増やさない）。
 * @param {object} map 街の地図
 * @param {object} npc 止める NPC（書き換える）
 * @param {number} dt 経過時間（ミリ秒）
 * @returns {void}
 */
export function holdRoutine(map, npc, dt) {
  stopWander(map, npc, dt);
  if (npc.errand) npc.errand.path = null;
}

/**
 * 近づいている途中の NPC の道のりを忘れる。stepTown が、近づきの間は毎ティック呼ぶ
 * （歩きは stepExchange の近づきが行い、道のりから外れるので、終わった後に求め直す）。
 * @param {object} npc NPC（書き換える）
 * @returns {void}
 */
export function forgetPath(npc) {
  if (npc.errand) npc.errand.path = null;
}

/**
 * いない状態から戻った NPC の予定を初期に戻す（うろつきを作り直し、用事を無くす）。
 * stepTown が returnDuePeople の戻った NPC に呼ぶ。戻ったあとは予定どおりに動く。
 * @param {object} npc 戻った NPC（書き換える）
 * @returns {void}
 */
export function resetRoutine(npc) {
  npc.wander = createWander();
  npc.errand = null;
}
