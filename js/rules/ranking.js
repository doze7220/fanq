/**
 * 責務: ランキング（順位・勝ち数・負け数）の状態の作成と、ファイトの決着による順位の動きと勝ち数・負け数の記録、順位の読み。
 * 順位と勝ち数・負け数を変えるのは recordFight だけ（呼ぶのは js/rules/fightSettlement.js の settleFight だけ。シーン・描画・戦闘で数え直さない）。
 */

/**
 * 一人の勝ち数・負け数。
 * @typedef {object} FightRecord
 * @property {number} wins 勝ち数
 * @property {number} losses 負け数
 */

/**
 * ランキングの状態。保存しやすいよう人の番号だけを持つ。
 * @typedef {object} Ranking
 * @property {number[]} order 人の番号を1位から順に並べた配列（長さはプレイヤーを含めた人数）
 * @property {Record<number, FightRecord>} records 人の番号ごとの勝ち数・負け数
 */

/**
 * ランキング画面が読む1行分。
 * @typedef {object} RankingEntry
 * @property {number} id 人の番号
 * @property {number} rank 1 始まりの順位
 * @property {number} wins 勝ち数
 * @property {number} losses 負け数
 */

/**
 * 人のステータスの合計（最大HP＋攻撃力＋最大スタミナ）。最初の並べ方だけに使う。
 * @param {{ stats: { maxHp: number, power: number, maxStamina: number } }} person 人
 * @returns {number} 合計
 */
function statsTotal(person) {
  return person.stats.maxHp + person.stats.power + person.stats.maxStamina;
}

/**
 * 最初のランキングを作る。プレイヤー以外をステータスの合計の高い順（同じなら id の小さい順）に並べ、最後にプレイヤーを置く。
 * 勝ち数・負け数は全員 0。
 * @param {Array<{ id: number, stats: { maxHp: number, power: number, maxStamina: number } }>} people 人の配列（プレイヤーを含んでよい）
 * @param {{ id: number }} player プレイヤー
 * @returns {Ranking} 新しいランキング
 */
export function createRanking(people, player) {
  const npcs = people.filter((p) => p.id !== player.id);
  npcs.sort((a, b) => statsTotal(b) - statsTotal(a) || a.id - b.id);
  const order = npcs.map((p) => p.id);
  order.push(player.id);
  /** @type {Record<number, FightRecord>} */
  const records = {};
  for (const id of order) records[id] = { wins: 0, losses: 0 };
  return { order, records };
}

/**
 * 人の順位を返す。
 * @param {Ranking} ranking ランキング
 * @param {number} id 人の番号
 * @returns {number} 1 始まりの順位（いない番号は 0）
 */
export function rankOf(ranking, id) {
  return ranking.order.indexOf(id) + 1;
}

/**
 * ランキングの人数を返す。
 * @param {Ranking} ranking ランキング
 * @returns {number} 人数
 */
export function rankCount(ranking) {
  return ranking.order.length;
}

/**
 * 1位から順の行を返す（ランキング画面が読む）。毎回新しい配列を返す。
 * @param {Ranking} ranking ランキング
 * @returns {RankingEntry[]} 1位から順の行
 */
export function rankingEntries(ranking) {
  return ranking.order.map((id, i) => ({
    id,
    rank: i + 1,
    wins: ranking.records[id].wins,
    losses: ranking.records[id].losses,
  }));
}

/**
 * ファイトの決着を記録する。順位と勝ち数・負け数を変えるのはここだけ。呼ぶのは settleFight だけ。
 * 動き方の3通り：
 * 引き分け（winner が null）は何もしない（勝ち数・負け数も数えない）。
 * 下位が上位に勝ったら二人の順位を入れ替える。
 * 上位が下位に勝ったら負けた下位が1つ下がる（すぐ下の人と入れ替わる。最下位なら変わらない）。
 * 勝った側の wins と負けた側の losses は、引き分け以外で1ずつ増える。
 * @param {Ranking} ranking ランキング（書き換える）
 * @param {[number, number]} ids 二人の番号 [a, b]
 * @param {0 | 1 | null} winner 勝った側の添字（ids の添字。BattleOutcome.winner と同じ形）。引き分けは null
 * @returns {void}
 */
export function recordFight(ranking, ids, winner) {
  if (winner === null) return;
  const winId = ids[winner];
  const loseId = ids[1 - winner];
  ranking.records[winId].wins += 1;
  ranking.records[loseId].losses += 1;
  const order = ranking.order;
  const wi = order.indexOf(winId);
  const li = order.indexOf(loseId);
  if (wi > li) {
    order[wi] = loseId;
    order[li] = winId;
  } else if (li < order.length - 1) {
    const below = order[li + 1];
    order[li + 1] = loseId;
    order[li] = below;
  }
}
