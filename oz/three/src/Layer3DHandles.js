/**
 * @fileoverview 責務: 地面と立て看板の操作のための物（凍結）を作り、各操作の引数を検証（Layer3DArgs.js）してから
 * 中身（Layer3DLook・Layer3DBillboard）へ渡す。Three.js を import しない。
 */
import {
  assertDuration,
  assertFlipped,
  assertFrame,
  assertOpacity,
  assertPosition,
  assertVisible,
} from './Layer3DArgs.js';

/**
 * 地面の操作のための物（Layer3D.addGround・addImageGround の戻り値）。凍結されている。
 * どの操作も結果は次の描画から反映される（setOpacity・setVisible は呼んだその場で材質と表示に書き込み、次の描画で見える）。
 * 取り除く・動かす操作は無い。
 * @typedef {object} Layer3DGroundHandle
 * @property {(opacity: number) => void} setOpacity
 *   不透明度をすぐ変える（0 以上 1 以下。1 が元のまま、0 で見えない）。だんだん変えている途中なら、その動きを取りやめる
 * @property {(opacity: number, duration: number) => void} fadeTo
 *   不透明度を、今の値から opacity へ、duration ミリ秒（0 以上の有限の数値。0 ならすぐ）かけて変える。
 *   動きはゲームの時間でティックごとに進む。途中で次の fadeTo を呼んだら、その時点の不透明度から動き始める
 * @property {(visible: boolean) => void} setVisible
 *   隠す（false）・見せる（true）。一瞬で切り替える。隠しても不透明度の値と、だんだん変える動きは変わらない
 * @property {number} opacity 今の不透明度（読み取り専用。だんだん変えている途中なら、その時点の値）
 * @property {boolean} visible 見せているか（読み取り専用。setVisible で決めた値。初めは true）
 */

/**
 * 立て看板の操作のための物（Layer3D.addBillboard の戻り値）。凍結されている。
 * どの操作も結果は次の描画から反映される。取り除く操作は無い。
 * 見え方の5つ（setOpacity・fadeTo・setVisible・opacity・visible）は Layer3DGroundHandle と同じ。
 * @typedef {object} Layer3DBillboardHandle
 * @property {(frame: {x: number, y: number, width: number, height: number}) => void} setFrame
 *   コマを切り替える（同じ画像の別の範囲）。x・y は 0 以上の整数、width・height は 1 以上の整数
 * @property {(flipped: boolean) => void} setFlipped 左右を反転する（true）・元に戻す（false）
 * @property {(x: number, y: number) => void} setPosition 足元の位置を変える（地図の座標、有限の数値）
 * @property {(opacity: number) => void} setOpacity 不透明度をすぐ変える（Layer3DGroundHandle と同じ）
 * @property {(opacity: number, duration: number) => void} fadeTo 不透明度をだんだん変える（Layer3DGroundHandle と同じ）
 * @property {(visible: boolean) => void} setVisible 隠す・見せる（Layer3DGroundHandle と同じ）
 * @property {number} opacity 今の不透明度（読み取り専用）
 * @property {boolean} visible 見せているか（読み取り専用）
 */

/**
 * 見え方の5つの操作を、操作の物に足す。各操作は引数を検証（文の頭は `[oz] Layer3D.<kind>.<操作名>: `）してから見え方へ渡す。
 * opacity・visible は読み取り専用の getter として足す（Object.defineProperties を使う）。
 * 決まり：getter を持つ物を `...` で展開して別の物へ写してはならない。展開するとその時点の値が写されて、動かなくなる。
 * 凍結（Object.freeze）は、足し終えた後に呼び出し側が行う。
 * @param {object} handle 足し先の操作の物（まだ凍結していない）
 * @param {string} kind 操作の物の種類（'ground' か 'billboard'。エラーの文の頭に入る）
 * @param {import('./Layer3DLook.js').Layer3DLook} look 渡す先の見え方
 * @returns {object} handle（同じ物）
 */
function defineLookOperations(handle, kind, look) {
  return Object.defineProperties(handle, {
    setOpacity: {
      enumerable: true,
      value(opacity) {
        assertOpacity(`${kind}.setOpacity`, opacity);
        look.setOpacity(opacity);
      },
    },
    fadeTo: {
      enumerable: true,
      value(opacity, duration) {
        assertOpacity(`${kind}.fadeTo`, opacity);
        assertDuration(`${kind}.fadeTo`, duration);
        look.fadeTo(opacity, duration);
      },
    },
    setVisible: {
      enumerable: true,
      value(visible) {
        assertVisible(`${kind}.setVisible`, visible);
        look.setVisible(visible);
      },
    },
    opacity: {
      enumerable: true,
      get() {
        return look.opacity;
      },
    },
    visible: {
      enumerable: true,
      get() {
        return look.visible;
      },
    },
  });
}

/**
 * 地面の操作のための物を作る。
 * @param {import('./Layer3DLook.js').Layer3DLook} look 地面の見え方（Layer3DView.addGround・addImageGround が返した物）
 * @returns {Layer3DGroundHandle} 凍結した操作の物
 */
export function createGroundHandle(look) {
  return Object.freeze(defineLookOperations({}, 'ground', look));
}

/**
 * 立て看板の操作のための物を作る。コマは写して渡す（呼び出し側がコマのオブジェクトを後から書き換えても影響しない）。
 * 見え方は billboard.look を使う。
 * @param {import('./Layer3DBillboard.js').Layer3DBillboard} billboard Layer3DView.addBillboard が返した立て看板
 * @returns {Layer3DBillboardHandle} 凍結した操作の物
 */
export function createBillboardHandle(billboard) {
  const handle = {
    setFrame(frame) {
      assertFrame('billboard.setFrame', frame);
      billboard.setFrame({ x: frame.x, y: frame.y, width: frame.width, height: frame.height });
    },
    setFlipped(flipped) {
      assertFlipped('billboard.setFlipped', flipped);
      billboard.setFlipped(flipped);
    },
    setPosition(x, y) {
      assertPosition('billboard.setPosition', x, y);
      billboard.setPosition(x, y);
    },
  };
  return Object.freeze(defineLookOperations(handle, 'billboard', billboard.look));
}
