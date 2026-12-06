/** 責務: 乱数を引く（種を渡せる乱数）。乱数はここだけで引く。 */

/**
 * 種から決まる乱数の生成器（mulberry32）を作る。同じ種なら同じ並びになる。
 * @param {number} seed 種（整数として扱う）
 * @returns {{next: function(): number, int: function(number): number, range: function(number, number): number}}
 *   next: [0,1) の実数／int(n): 0〜n-1 の整数／range(min, max): min 以上 max 未満の実数
 */
export function createRng(seed) {
  let state = seed >>> 0;
  /**
   * 次の乱数を [0,1) の実数で返す。
   * @returns {number} [0,1) の実数
   */
  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next,
    /**
     * 0〜n-1 の整数を返す。
     * @param {number} n 個数（1以上の整数）
     * @returns {number} 0〜n-1 の整数
     */
    int(n) {
      return Math.floor(next() * n);
    },
    /**
     * min 以上 max 未満の実数を返す。
     * @param {number} min 下限
     * @param {number} max 上限
     * @returns {number} min〜max の実数
     */
    range(min, max) {
      return min + next() * (max - min);
    },
  };
}

/**
 * 起動ごとに違う種を返す。
 * @returns {number} 32ビット符号なし整数の種
 */
export function randomSeed() {
  return Math.floor(Math.random() * 4294967296) >>> 0;
}

/**
 * 渡された乱数から、別の乱数の種を1つ引く。
 * ルールの乱数から別の乱数の種を作るときに使う（同じ種の流れなら同じ種になる）。
 * @param {{ next: function(): number }} rng 乱数（createRng の戻り値）
 * @returns {number} 32ビット符号なし整数の種
 */
export function nextSeed(rng) {
  return Math.floor(rng.next() * 4294967296) >>> 0;
}
