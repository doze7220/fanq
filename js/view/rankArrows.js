/**
 * 責務: ランキングボードの順位の動きの矢印の、見せ方だけの状態（前に見た順位・人ごとの矢印の向きと残り時間）を持つ。
 * 順位はシーンから受け取って比べるだけで、順位そのものは求めない（ranking.js が持つ）。oz を import しない。
 */
import { RANK_BOARD } from '../tuning.js';

/**
 * 矢印の向き。
 * @type {Readonly<{ up: 'up', down: 'down' }>}
 */
export const ARROW_DIRECTIONS = Object.freeze({ up: 'up', down: 'down' });

/**
 * 人の番号と順位の組（`ranking.js` の `rankingEntries` の行はこの形を満たす）。
 * @typedef {object} RankReading
 * @property {number} id 人の番号
 * @property {number} rank 1 始まりの順位
 */

/**
 * 順位の動きの矢印の見せ方の状態。前に見た順位と今の順位を比べ、上がった人に上向き・下がった人に下向きを
 * `RANK_BOARD.arrowMs` の間付ける。
 *
 * 決まり: シーンは、ボードが出ている間（街のシーンの update の中）だけ `update` を呼ぶ。呼ばれない間は
 * 残り時間も前に見た順位も止まり、再び呼ばれたときに、呼ばれなくなる前と今の順位を比べた向きが付く
 * （その間に動いて元に戻った人には付かない）。勝った人・負けた人だけでなく、押し上げられた人
 * （上位が勝って負けた下位と入れ替わった「すぐ下の人」）にも、順位の差から上向きが付く。
 */
export class RankArrows {
  /**
   * @param {RankReading[]} readings 始めの順位（始めは誰にも矢印を付けない）
   */
  constructor(readings) {
    /** @type {Map<number, number>} 人の番号 → 前に見た順位 */
    this.previousRanks = new Map(readings.map((r) => [r.id, r.rank]));
    /** @type {Map<number, { direction: string, remainingMs: number }>} 人の番号 → 矢印の向きと残り時間 */
    this.arrows = new Map();
  }

  /**
   * 今の順位を受け取って矢印を付け、残り時間を進める。前に見た順位があって今と違う人には、
   * 向き（今 < 前 なら上向き）を付けて残り時間を `RANK_BOARD.arrowMs` にする（すでに付いていても付け直す）。
   * その後、全員の残り時間を `dt` だけ減らし、0 以下になったもの・今回渡されなかった人のものを消す。
   * 最後に前に見た順位を今回の順位にする（`TopRankBanner.update` と同じ「付けてから dt を引く」順）。
   * @param {RankReading[]} readings 今の順位
   * @param {number} dt 経過時間（ミリ秒）
   * @returns {void}
   */
  update(readings, dt) {
    const present = new Set();
    for (const { id, rank } of readings) {
      present.add(id);
      const previous = this.previousRanks.get(id);
      if (previous !== undefined && previous !== rank) {
        this.arrows.set(id, {
          direction: rank < previous ? ARROW_DIRECTIONS.up : ARROW_DIRECTIONS.down,
          remainingMs: RANK_BOARD.arrowMs,
        });
      }
    }
    for (const [id, arrow] of this.arrows) {
      arrow.remainingMs -= dt;
      if (arrow.remainingMs <= 0 || !present.has(id)) this.arrows.delete(id);
    }
    this.previousRanks = new Map(readings.map((r) => [r.id, r.rank]));
  }

  /**
   * その人の矢印の向き。
   * @param {number} id 人の番号
   * @returns {string|null} `ARROW_DIRECTIONS` の値。付いていなければ null
   */
  arrowOf(id) {
    const arrow = this.arrows.get(id);
    return arrow ? arrow.direction : null;
  }
}
