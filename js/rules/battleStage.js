/**
 * 責務: 戦闘の舞台（左右の端と二人の始まりの立ち位置）の決め方と、二人の位置の計算（体と体の間・歩きを舞台の端と体のぶつかりで止めること）。
 * 舞台の幅・体のぶつかり・舞台の端での止め方はここだけで求める（シーン・描画・NPC の戦い方・当たる瞬間の解決で数え直さない）。
 */
import { BATTLE, BATTLE_VIEW, SCREEN } from '../tuning.js';

/**
 * 戦闘の舞台。位置は戦闘の画面のドット（SCREEN ÷ BATTLE_VIEW.scale）。
 * @typedef {Object} BattleStage
 * @property {number} left 体が出られない左の端（ドット）
 * @property {number} right 体が出られない右の端（ドット）
 * @property {[number, number]} startXs fighters[i] の始まりの足元の x（ドット）
 */

/**
 * 今回の舞台を毎回新しいオブジェクトで返す。舞台の幅を決めるのはここだけ（あとで地図から決まる値に替えるときは、ここを替えるか、createBattle に別の舞台を渡す）。
 * @returns {BattleStage} 左端 0・右端は戦闘の画面の右端・始まりの立ち位置は BATTLE_VIEW.playerX・npcX の舞台
 */
export function standardStage() {
  return {
    left: 0,
    right: SCREEN.width / BATTLE_VIEW.scale,
    startXs: [BATTLE_VIEW.playerX, BATTLE_VIEW.npcX],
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
  const target = [0, 1].map((i) => Math.min(Math.max(xs[i] + steps[i], stage.left + hw), stage.right - hw));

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
