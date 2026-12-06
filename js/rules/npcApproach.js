/**
 * 責務: NPC が相手の横まで歩いて近づく1回分の歩き（行き先の点・向きの決め方・着いたかの判定）。
 * 当たりは js/rules/people.js の walkPerson（walkable.js）に任せ、ここで立てるかを判定しない。
 */
import { COIN, NPC } from '../tuning.js';
import { walkPerson } from './people.js';

/**
 * 軸ごとの差から、歩く向き（-1・0・1）を求める。差の絶対値が NPC.arriveDots 以下なら 0。
 * @param {number} diff 行き先 − いまの位置（ドット）
 * @returns {number} 向き（-1・0・1）
 */
function axisDir(diff) {
  if (Math.abs(diff) <= NPC.arriveDots) return 0;
  return diff > 0 ? 1 : -1;
}

/**
 * NPC を、相手の横へ向けて1回分歩かせる。行き先の点は毎回、相手のいまの位置から求め直す
 * （person.x が target.x より小さければ target.x − COIN.approachGapDots、そうでなければ + 、y は target.y）。
 * 相手との距離が COIN.approachStopDots 以下なら止まって真を返す。そうでなければ、行き先との差が
 * NPC.arriveDots より大きい軸だけ向きを付けて歩く。両軸とも 0 なら止まって真を返す。
 * 立てるかの判定は walkPerson に任せる（壁で止められても、ここでは何もしない）。
 * @param {object} map 街の地図（walkPerson に渡す）
 * @param {import('./people.js').Person} person 歩かせる NPC（書き換える）
 * @param {import('./people.js').Person} target 近づく相手
 * @param {number} dt 経過時間（ミリ秒）
 * @returns {boolean} 着いたら真
 */
export function stepApproach(map, person, target, dt) {
  if (Math.hypot(target.x - person.x, target.y - person.y) <= COIN.approachStopDots) {
    walkPerson(map, person, 0, 0, NPC.walkSpeed, dt);
    return true;
  }
  const goalX = person.x < target.x ? target.x - COIN.approachGapDots : target.x + COIN.approachGapDots;
  const dirX = axisDir(goalX - person.x);
  const dirY = axisDir(target.y - person.y);
  if (dirX === 0 && dirY === 0) {
    walkPerson(map, person, 0, 0, NPC.walkSpeed, dt);
    return true;
  }
  walkPerson(map, person, dirX, dirY, NPC.walkSpeed, dt);
  return false;
}
