/**
 * 責務: ファイトの決着の受け取り（js/rules/fightSettlement.js の settleFight）が、コイン・オファーの片付け・HP の書き戻し（スタミナは書き戻さない）・暗転・順位と勝ち数・負け数を、
 * 勝ち・負け・引き分けのどれでも（プレイヤーと NPC、NPC 同士のどちらでも）正しく行うことを確かめる。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { COIN } from '../js/tuning.js';
import { parseTownMap } from '../js/rules/townMap.js';
import { createTown } from '../js/rules/town.js';
import { OFFER_PHASES, isEngaged } from '../js/rules/coinExchange.js';
import { AWAY_REASONS, isAway } from '../js/rules/living.js';
import { rankOf } from '../js/rules/ranking.js';
import { settleFight } from '../js/rules/fightSettlement.js';

/**
 * 検証用の開けた地図（歩道。プレイヤーの出発点 @ を1つ含む）。
 * @returns {Readonly<object>} 地図
 */
function openMap() {
  return parseTownMap([',,,,,,,,,,,,', ',,,,,,,,,,,,', ',,,,,,,,,,,,', ',,,,@,,,,,,,', ',,,,,,,,,,,,', ',,,,,,,,,,,,']);
}

/**
 * 開けた地図の全体を覆う縄張りの四角を5つ作る（createTown に territoryRects として渡す）。
 * @returns {{ colMin: number, colMax: number, rowMin: number, rowMax: number }[]} 地図全体の四角 5つ
 */
function wholeMapRects() {
  return Array.from({ length: 5 }, () => ({ colMin: 0, colMax: 11, rowMin: 0, rowMax: 5 }));
}

/**
 * NPC 3人の街を作り、二人（from → to）の間に fighting のオファーを作る。
 * @param {number} fromIndex 見せる人の people の添字
 * @param {number} toIndex 見せられる人の people の添字
 * @returns {{ town: object, from: object, to: object, offer: object }} 街・二人・オファー
 */
function townWithFight(fromIndex, toIndex) {
  const town = createTown({ seed: 9, npcCount: 3, map: openMap(), territoryRects: wholeMapRects() });
  const from = town.people[fromIndex];
  const to = town.people[toIndex];
  const offer = {
    from,
    to,
    phase: OFFER_PHASES.fighting,
    leftMs: 0,
    autoAnswer: true,
    approachMs: 0,
  };
  town.exchange.offers.push(offer);
  return { town, from, to, offer };
}

/**
 * 結果の形を作る。
 * @param {0|1|null} winner 勝った添字
 * @param {number[]} hps 二人の HP
 * @returns {object} 戦闘の結果
 */
function outcomeOf(winner, hps) {
  return {
    winner,
    reason: 'ko',
    fighters: [
      { hp: hps[0] },
      { hp: hps[1] },
    ],
  };
}

for (const [label, fi, ti] of [
  ['プレイヤーと NPC', 0, 1],
  ['NPC 同士', 1, 2],
]) {
  test(`settleFight (${label}): 勝つとコイン +1・負けると −1、オファーが取り除かれ、組にしばらく見せない時間が付く`, () => {
    for (const winner of [0, 1]) {
      const { town, from, to, offer } = townWithFight(fi, ti);
      const outcome = outcomeOf(winner, [5, 6]);
      settleFight(town, offer, [from, to], outcome);
      assert.deepEqual([from.hp, to.hp], [outcome.fighters[0].hp, outcome.fighters[1].hp]);
      const [w, l] = winner === 0 ? [from, to] : [to, from];
      assert.equal(w.coins, COIN.startCoins + 1);
      assert.equal(l.coins, COIN.startCoins - 1);
      assert.equal(town.exchange.offers.length, 0);
      assert.equal(isEngaged(town.exchange, from), false);
      assert.equal(town.exchange.cooldowns.length, 1);
      assert.equal(town.exchange.cooldowns[0].leftMs, COIN.rematchCooldownMs);
    }
  });

  test(`settleFight (${label}): 引き分けではコインも順位も勝ち数・負け数も動かず、HP は書き戻される`, () => {
    const { town, from, to, offer } = townWithFight(fi, ti);
    const before = town.ranking.order.slice();
    settleFight(town, offer, [from, to], outcomeOf(null, [7, 8]));
    assert.equal(from.coins, COIN.startCoins);
    assert.equal(to.coins, COIN.startCoins);
    assert.deepEqual(town.ranking.order, before);
    assert.deepEqual(town.ranking.records[from.id], { wins: 0, losses: 0 });
    assert.deepEqual(town.ranking.records[to.id], { wins: 0, losses: 0 });
    assert.deepEqual([from.hp, to.hp], [7, 8]);
  });

  test(`settleFight (${label}): outcome にスタミナを入れても、人にスタミナの項目ができない（スタミナを書き戻さない）`, () => {
    const { town, from, to, offer } = townWithFight(fi, ti);
    const outcome = outcomeOf(0, [5, 6]);
    outcome.fighters[0].stamina = 3;
    outcome.fighters[1].stamina = 4;
    settleFight(town, offer, [from, to], outcome);
    assert.equal('stamina' in from, false);
    assert.equal('stamina' in to, false);
  });

  test(`settleFight (${label}): HP 0 の人だけが暗転する（両方 0 も）`, () => {
    for (const [hps, away] of [
      [[0, 5], [true, false]],
      [[5, 0], [false, true]],
      [[0, 0], [true, true]],
      [[5, 5], [false, false]],
    ]) {
      const { town, from, to, offer } = townWithFight(fi, ti);
      settleFight(town, offer, [from, to], outcomeOf(hps[0] === 0 ? 1 : 0, hps));
      assert.deepEqual([isAway(from), isAway(to)], away, `hps ${hps}`);
      if (away[0]) assert.equal(from.away.reason, AWAY_REASONS.knockout);
    }
  });

  test(`settleFight (${label}): 順位と勝ち数・負け数が動く（下位が上位に勝てば入れ替え、上位が勝てば負けた下位が1つ下がる）`, () => {
    const { town, from, to, offer } = townWithFight(fi, ti);
    const rf = rankOf(town.ranking, from.id);
    const rt = rankOf(town.ranking, to.id);
    const upper = rf < rt ? from : to;
    const lower = upper === from ? to : from;
    const winnerIndex = lower === from ? 0 : 1;
    const lowerRank = rankOf(town.ranking, lower.id);
    const upperRank = rankOf(town.ranking, upper.id);
    settleFight(town, offer, [from, to], outcomeOf(winnerIndex, [5, 5]));
    assert.equal(rankOf(town.ranking, lower.id), upperRank);
    assert.equal(rankOf(town.ranking, upper.id), lowerRank);
    assert.deepEqual(town.ranking.records[lower.id], { wins: 1, losses: 0 });
    assert.deepEqual(town.ranking.records[upper.id], { wins: 0, losses: 1 });
  });
}

test('settleFight: 上位が勝つと、負けた下位が1つ下がる', () => {
  const { town, from, to, offer } = townWithFight(1, 2);
  const rf = rankOf(town.ranking, from.id);
  const rt = rankOf(town.ranking, to.id);
  const winnerIndex = rf < rt ? 0 : 1;
  const loser = winnerIndex === 0 ? to : from;
  const loserRank = rankOf(town.ranking, loser.id);
  settleFight(town, offer, [from, to], outcomeOf(winnerIndex, [5, 5]));
  assert.equal(rankOf(town.ranking, loser.id), Math.min(loserRank + 1, town.ranking.order.length));
});
