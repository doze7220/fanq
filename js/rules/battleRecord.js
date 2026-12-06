/**
 * 責務: 開発用の起動方法（?battle）の戦闘の戦績（プレイヤーの勝ち・負け・引き分けの数）の作成・加算・勝率の計算を持つ。
 * 街の順位と勝ち数・負け数（js/rules/ranking.js）とは別のもので、混ぜない。
 */

/**
 * 戦績。プレイヤー（fighters[0]）から見た数。
 * @typedef {Object} BattleRecord
 * @property {number} wins 勝ち
 * @property {number} losses 負け
 * @property {number} draws 引き分け
 */

/**
 * 戦績の要約（新しいオブジェクト）。
 * @typedef {Object} BattleRecordSummary
 * @property {number} wins 勝ち
 * @property {number} losses 負け
 * @property {number} draws 引き分け
 * @property {number} total 試合数（勝ち + 負け + 引き分け）
 * @property {number|null} winRate 勝率（勝ち ÷ 引き分けを含む試合数）。試合が 0 のときは null
 */

/**
 * すべて 0 の戦績を作る。
 * @returns {BattleRecord}
 */
export function createBattleRecord() {
  return { wins: 0, losses: 0, draws: 0 };
}

/**
 * 試合の結果を戦績に足す。戦績の数を変えるのはここだけ。
 * @param {BattleRecord} record 足し先の戦績（書き換える）
 * @param {0|1|null} winner BattleOutcome.winner（0 はプレイヤーの勝ち、1 は負け、null は引き分け）
 * @returns {void}
 */
export function addBattleResult(record, winner) {
  if (winner === 0) record.wins += 1;
  else if (winner === 1) record.losses += 1;
  else record.draws += 1;
}

/**
 * 戦績の要約を新しいオブジェクトで返す。勝率はここだけで求める（呼び出し側で数え直さない）。
 * 勝率は勝ち ÷ 引き分けを含む試合数。試合が 0 のときは割り算をせず winRate は null。
 * @param {BattleRecord} record 戦績（読むだけ）
 * @returns {BattleRecordSummary}
 */
export function battleRecordSummary(record) {
  const { wins, losses, draws } = record;
  const total = wins + losses + draws;
  return { wins, losses, draws, total, winRate: total === 0 ? null : wins / total };
}
