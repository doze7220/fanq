/**
 * 責務: 人の状態（人ごとのオブジェクト）の作成と、向き・経過時間からの1回分の歩き。
 * 当たりは js/rules/walkable.js の moveWithCollision に任せ、ここで立てるかを判定しない。
 */
import { moveWithCollision } from './walkable.js';

/**
 * 人（プレイヤー・NPC）の状態。人ごとの1つのオブジェクト。
 * @typedef {object} Person
 * @property {number} id 人の番号（プレイヤーは 0）
 * @property {number} x 足元の点のx（ドット。小数）
 * @property {number} y 足元の点のy（ドット。小数）
 * @property {'right'|'left'} facing 左右の向き
 * @property {boolean} moving 歩いている（向きの入力がある）なら真
 * @property {number} walked 歩いた距離の合計（ドット。描画が歩きのコマを選ぶのに使う）
 * @property {number} look 見た目の番号（色の組み合わせは描画が持つ）
 */

/**
 * 人のオブジェクトを作る。
 * @param {{ id: number, x: number, y: number, look: number, facing?: 'right'|'left' }} init 初期値（facing の省略は右向き）
 * @returns {Person} 作った人
 */
export function createPerson({ id, x, y, look, facing = 'right' }) {
  return { id, x, y, facing, moving: false, walked: 0, look };
}

/**
 * 人を1回分歩かせる。向き (dirX, dirY) は長さ1にそろえる（斜めは 1/√2）。
 * 動かす距離は speed × dt / 1000 ドット。dirX が 0 でないときだけ facing を変える。
 * moving は向きが 0 でないとき真。実際に動いた距離を walked に足す。
 * @param {object} map 街の地図（walkable.js の moveWithCollision に渡す）
 * @param {Person} person 歩かせる人（書き換える）
 * @param {number} dirX 向きの x 成分（-1・0・1）
 * @param {number} dirY 向きの y 成分（-1・0・1）
 * @param {number} speed 速さ（ドット／秒）
 * @param {number} dt 経過時間（ミリ秒）
 * @returns {{ moved: number, blocked: boolean }} 実際に動いた距離（ドット）と、向きの成分のある軸が止められたか
 */
export function walkPerson(map, person, dirX, dirY, speed, dt) {
  if (dirX !== 0) person.facing = dirX > 0 ? 'right' : 'left';
  if (dirX === 0 && dirY === 0) {
    person.moving = false;
    return { moved: 0, blocked: false };
  }
  person.moving = true;
  const len = Math.hypot(dirX, dirY);
  const dist = (speed * dt) / 1000;
  const r = moveWithCollision(map, person.x, person.y, (dirX / len) * dist, (dirY / len) * dist);
  const moved = Math.hypot(r.x - person.x, r.y - person.y);
  person.x = r.x;
  person.y = r.y;
  person.walked += moved;
  const blocked = (dirX !== 0 && r.blockedX) || (dirY !== 0 && r.blockedY);
  return { moved, blocked };
}

/**
 * 人を、x の側に向ける。x が人より右なら右向き、左なら左向き、同じなら変えない。位置・moving は変えない。
 * @param {Person} person 向きを変える人（書き換える）
 * @param {number} x 向く先のx（ドット）
 * @returns {void}
 */
export function faceToward(person, x) {
  if (x > person.x) person.facing = 'right';
  else if (x < person.x) person.facing = 'left';
}
