/**
 * 責務: 戦闘の舞台の形（左右の端・始まりの立ち位置・街の位置）と決まった舞台、始まりの位置からの向き、二人の位置の計算（体と体の間・体を端の内に収める範囲・後ろの端までの残り・端での止め方）。
 * 体のぶつかり・足元の範囲・舞台の端での止め方はここだけで求める（地図から舞台を作る所でも数え直さない）。地図から舞台を作るのは js/rules/townStage.js。
 */
import { BATTLE, BATTLE_VIEW, SCREEN } from '../tuning.js';

/**
 * 戦闘の舞台。位置は戦闘の画面のドット（SCREEN ÷ BATTLE_VIEW.scale）。
 * @typedef {Object} BattleStage
 * @property {number} left 体が出られない左の端（ドット）
 * @property {number} right 体が出られない右の端（ドット）
 * @property {[number, number]} startXs fighters[i] の始まりの足元の x（ドット）
 * @property {{ x: number, y: number } | null} townOrigin 戦闘の画面の x = 0・足元の線に当たる街のドット（x は映す範囲の左端、y はそろえた縦の位置。どちらも整数）。街から入る戦闘の舞台だけが持ち、決まった舞台（standardStage）は null
 */

/**
 * 街から入る戦闘の映す範囲の幅（ドット）＝戦闘の画面の横のドット数（SCREEN.width ÷ BATTLE_VIEW.scale）。
 * @type {number}
 */
export const STAGE_VIEW_DOTS = SCREEN.width / BATTLE_VIEW.scale;

/**
 * 開発用の起動方法（`?battle`）の決まった舞台を毎回新しいオブジェクトで返す。街から入る戦闘の舞台は js/rules/townStage.js の stageFromTown が地図から作る。
 * @returns {BattleStage} 左端 0・右端は STAGE_VIEW_DOTS・始まりの立ち位置は BATTLE_VIEW.playerX・npcX・townOrigin は null の舞台
 */
export function standardStage() {
  return {
    left: 0,
    right: STAGE_VIEW_DOTS,
    startXs: [BATTLE_VIEW.playerX, BATTLE_VIEW.npcX],
    townOrigin: null,
  };
}

/**
 * fighters[index] の向きを、始まりの立ち位置から求める。向きは戦闘の間ずっと変わらない（すれ違わない）。
 * @param {BattleStage} stage 舞台
 * @param {number} index 0 か 1
 * @returns {number} 1 なら右向き、-1 なら左向き
 * @throws {Error} 二人の始まりの x が同じとき
 */
export function facingAt(stage, index) {
  const facing = Math.sign(stage.startXs[1 - index] - stage.startXs[index]);
  if (facing === 0) {
    throw new Error('二人の始まりの立ち位置が同じです');
  }
  return facing;
}

/**
 * 体と体の間（0 で体がぶつかっている）。二人とも同じ体の幅（BATTLE.bodyHalfWidth）。
 * 届くかの判定（battleHit.js の inReach）はこれを読み、数え直さない。
 * @param {{ x: number }} a 一人目
 * @param {{ x: number }} b 二人目
 * @returns {number} |a.x − b.x| − 2 × bodyHalfWidth
 */
export function bodyGap(a, b) {
  return Math.abs(a.x - b.x) - 2 * BATTLE.bodyHalfWidth;
}

/**
 * 舞台の端から、足元の x が取れる範囲（体が端より外へ出ない範囲）を求める。範囲の式はここだけ（moveFighters もこれを呼ぶ）。
 * 座標は戦闘の画面のドットでも街のドットでもよく、渡した座標で返す。
 * 街の地図から舞台を作る所（js/rules/townStage.js）も、体と体の間・足元の範囲は footRange・edgesForFeet・standApart と bodyGap を呼び、数え直さない。
 * @param {{ left: number, right: number }} edges 舞台の左右の端
 * @returns {{ min: number, max: number }} 足元の x の範囲（left + 体の半分 〜 right − 体の半分）
 */
export function footRange(edges) {
  const hw = BATTLE.bodyHalfWidth;
  return { min: edges.left + hw, max: edges.right - hw };
}

/**
 * 体が後ろ（向きの逆）へ下がれる残り（足元から、足元の範囲の端まで）を求める。
 * 舞台の端までの距離はここだけで求める。NPC の戦い方（js/rules/npcFighting.js）はこれを呼び、数え直さない。
 * @param {BattleStage} stage 舞台
 * @param {{ x: number, facing: number }} body 体（戦う人でも、NPC が受け取った相手の見た目の位置でもよい）
 * @returns {number} facing が正（右向き）なら x − min、そうでなければ max − x（ドット。範囲の外にいれば負になりうる。そのまま返す）
 */
export function roomBehind(stage, body) {
  const range = footRange(stage);
  return body.facing > 0 ? body.x - range.min : range.max - body.x;
}

/**
 * footRange の逆。足元の x が取れる範囲がちょうど [minX, maxX] になる舞台の端を求める。座標は渡したものと同じ座標で返す。
 * @param {number} minX 足元の x の下限
 * @param {number} maxX 足元の x の上限
 * @returns {{ left: number, right: number }} 舞台の左右の端（minX − 体の半分、maxX + 体の半分）
 */
export function edgesForFeet(minX, maxX) {
  const hw = BATTLE.bodyHalfWidth;
  return { left: minX - hw, right: maxX + hw };
}

/**
 * 二人の始まりの足元の x を決める。座標は渡した座標のまま（戦闘の画面でも街のドットでもよい）。
 * 手順：1 bodyGap が負なら、真ん中を中心に体がちょうどくっつく所（bodyGap が 0）まで左右に離す。
 * 2 範囲に収める：xl が min より小さければ xl = min にして xr を重ならない所以上にし、xr が max より大きければ xr = max にして xl を重ならない所以下にする。
 * 横の差がくっつく距離以上で範囲の中なら、x は動かない。
 * @param {number} xl 左の人の足元の x
 * @param {number} xr 右の人の足元の x（xl <= xr）
 * @param {{ min: number, max: number }} range 足元の x が取れる範囲（footRange の戻り値）
 * @returns {[number, number]} 二人の始まりの足元の x [左, 右]
 * @throws {Error} 範囲の幅が体のくっつく距離（2 × bodyHalfWidth）より狭いとき
 */
export function standApart(xl, xr, range) {
  const touch = 2 * BATTLE.bodyHalfWidth;
  if (range.max - range.min < touch) {
    throw new Error('足元の範囲が体のくっつく距離より狭いです');
  }
  if (bodyGap({ x: xl }, { x: xr }) < 0) {
    const center = (xl + xr) / 2;
    xl = center - touch / 2;
    xr = center + touch / 2;
  }
  if (xl < range.min) {
    xl = range.min;
    xr = Math.max(xr, xl + touch);
  }
  if (xr > range.max) {
    xr = range.max;
    xl = Math.min(xl, xr - touch);
  }
  return [xl, xr];
}

/**
 * 二人の歩きたい量を、舞台の端と体のぶつかりで止めて x に書き、実際に動いた量を返す。fighter.x を書くのはここだけ。
 * 二人の歩きを同時に解くので、添字の順によらず結果は同じ（左右を入れ替えた配置でも鏡の結果）。相手を押して動かすことはない。
 * 手順：1 体が端より外へ出ないよう止める。2 重なったら、前へ動いた量の比で戻す。3 x を書き、動いた量を返す。
 * @param {{ x: number }[]} fighters 二人（x を持つもの）
 * @param {number[]} steps 二人の歩きたい量（画面の x の符号付きのドット。stepFighter の戻り値）
 * @param {BattleStage} stage 舞台
 * @returns {[number, number]} 二人が実際に動いた量（符号付き）
 */
export function moveFighters(fighters, steps, stage) {
  const hw = BATTLE.bodyHalfWidth;
  const xs = [fighters[0].x, fighters[1].x];
  const range = footRange(stage);
  const target = [0, 1].map((i) => Math.min(Math.max(xs[i] + steps[i], range.min), range.max));

  // いまの x の大小で左に立つ人 L と右に立つ人 R を決める（添字で決め打ちしない）。
  const l = xs[0] <= xs[1] ? 0 : 1;
  const r = 1 - l;
  const gap = target[r] - target[l] - 2 * hw;
  if (gap < 0) {
    const forwardL = Math.max(0, target[l] - xs[l]);
    const forwardR = Math.max(0, xs[r] - target[r]);
    const total = forwardL + forwardR;
    if (total > 0) {
      const overlap = -gap;
      target[l] -= (overlap * forwardL) / total;
      target[r] += (overlap * forwardR) / total;
      // 小数の誤差で重ならないよう、ちょうど体2つ分にそろえる。
      if (forwardR === 0) {
        target[l] = target[r] - 2 * hw;
      } else {
        target[r] = target[l] + 2 * hw;
      }
    }
  }

  const moved = [target[0] - xs[0], target[1] - xs[1]];
  fighters[0].x = target[0];
  fighters[1].x = target[1];
  return [moved[0], moved[1]];
}
