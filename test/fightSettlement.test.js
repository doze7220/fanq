/**
 * 責務: ファイトの決着の受け取り（js/rules/fightSettlement.js の settleFight）が、コイン・オファーの片付け・HP とスタミナの書き戻し・暗転・順位と勝ち数・負け数を、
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
 * NPC 3人の街を作り、二人（from → to）の間に fighting のオファーを作る。
 * @param {number} fromIndex 見せる人の people の添字
 * @param {number} toIndex 見せられる人の people の添字
 * @returns {{ town: object, from: object, to: object, offer: object }} 街・二人・オファー
 */
function townWithFight(fromIndex, toIndex) {
  const town = createTown({ seed: 9, npcCount: 3, map: openMap() });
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
 * @param {number[]} staminas 二人のスタミナ
 * @returns {object} 戦闘の結果
 */
function outcomeOf(winner, hps, staminas) {
  return {
    winner,
    reason: 'ko',
    fighters: [
      { hp: hps[0], stamina: staminas[0] },
      { hp: hps[1], stamina: staminas[1] },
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
      const outcome = outcomeOf(winner, [5, 6], [3, 4]);
      settleFight(town, offer, [from, to], outcome);
      assert.deepEqual([from.hp, to.hp], [outcome.fighters[0].hp, outcome.fighters[1].hp]);
      assert.deepEqual([from.stamina, to.stamina], [outcome.fighters[0].stamina, outcome.fighters[1].stamina]);
      const [w, l] = winner === 0 ? [from, to] : [to, from];
      assert.equal(w.coins, COIN.startCoins + 1);
      assert.equal(l.coins, COIN.startCoins - 1);
      assert.equal(town.exchange.offers.length, 0);
      assert.equal(isEngaged(town.exchange, from), false);
      assert.equal(town.exchange.cooldowns.length, 1);
      assert.equal(town.exchange.cooldowns[0].leftMs, COIN.rematchCooldownMs);
    }
  });

  test(`settleFight (${label}): 引き分けではコインも順位も勝ち数・負け数も動かず、HP・スタミナは書き戻される`, () => {
    const { town, from, to, offer } = townWithFight(fi, ti);
    const before = town.ranking.order.slice();
    settleFight(town, offer, [from, to], outcomeOf(null, [7, 8], [1, 2]));
    assert.equal(from.coins, COIN.startCoins);
    assert.equal(to.coins, COIN.startCoins);
    assert.deepEqual(town.ranking.order, before);
    assert.deepEqual(town.ranking.records[from.id], { wins: 0, losses: 0 });
    assert.deepEqual(town.ranking.records[to.id], { wins: 0, losses: 0 });
    assert.deepEqual([from.hp, to.hp], [7, 8]);
    assert.deepEqual([from.stamina, to.stamina], [1, 2]);
  });

  test(`settleFight (${label}): HP 0 の人だけが暗転する（両方 0 も）`, () => {
    for (const [hps, away] of [
      [[0, 5], [true, false]],
      [[5, 0], [false, true]],
      [[0, 0], [true, true]],
      [[5, 5], [false, false]],
    ]) {
      const { town, from, to, offer } = townWithFight(fi, ti);
      settleFight(town, offer, [from, to], outcomeOf(hps[0] === 0 ? 1 : 0, hps, [1, 1]));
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
    settleFight(town, offer, [from, to], outcomeOf(winnerIndex, [5, 5], [1, 1]));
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
  settleFight(town, offer, [from, to], outcomeOf(winnerIndex, [5, 5], [1, 1]));
  assert.equal(rankOf(town.ranking, loser.id), Math.min(loserRank + 1, town.ranking.order.length));
});
