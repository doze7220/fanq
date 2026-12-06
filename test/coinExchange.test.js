/** 責務: コインのやり取り（js/rules/coinExchange.js）の、見せる相手の選び方・見せる・受ける条件・答える・コインの受け渡しを確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { COIN } from '../js/tuning.js';
import { createPerson } from '../js/rules/people.js';
import {
  OFFER_PHASES,
  createCoinExchange,
  canAcceptFight,
  isEngaged,
  pickShowTarget,
  showCoin,
  askedBy,
  answerOffer,
  markOf,
  beginFight,
  endFight,
} from '../js/rules/coinExchange.js';

/**
 * 戦う人を作る（HP・スタミナは満タン、所持コインは COIN.startCoins）。
 * @param {number} id 番号
 * @param {number} x 足元のx
 * @param {number} y 足元のy
 * @param {'right'|'left'} [facing] 向き
 * @returns {object} 人
 */
function fighter(id, x, y, facing = 'right') {
  const stats = { maxHp: 100, power: 10, maxStamina: 60 };
  return {
    ...createPerson({ id, x, y, look: 1, facing }),
    stats,
    hp: stats.maxHp,
    stamina: stats.maxStamina,
    coins: COIN.startCoins,
  };
}

test('pickShowTarget: 右向きなら右側の範囲内で一番近い人を選び、後ろ・遠い・上下にずれた人は選ばない', () => {
  const ex = createCoinExchange();
  const me = fighter(0, 100, 100, 'right');
  const near = fighter(1, 100 + COIN.showRangeDots / 4, 100);
  const far = fighter(2, 100 + COIN.showRangeDots / 2, 100);
  const behind = fighter(3, 100 - 4, 100);
  const tooFar = fighter(4, 100 + COIN.showRangeDots + 1, 100);
  const offY = fighter(5, 100 + 2, 100 + COIN.showRangeYDots + 1);
  assert.equal(pickShowTarget(ex, [me, far, near, behind, tooFar, offY], me), near);
  assert.equal(pickShowTarget(ex, [me, behind, tooFar, offY], me), null);
});

test('pickShowTarget: 左向きなら左側の人を選ぶ', () => {
  const ex = createCoinExchange();
  const me = fighter(0, 100, 100, 'left');
  const left = fighter(1, 100 - 10, 100);
  const right = fighter(2, 100 + 5, 100);
  assert.equal(pickShowTarget(ex, [me, right, left], me), left);
});

test('showCoin: 対象がいないと null で、オファーも印も増えない', () => {
  const ex = createCoinExchange();
  const me = fighter(0, 100, 100, 'right');
  const behind = fighter(1, 90, 100);
  assert.equal(showCoin(ex, [me, behind], me, { autoAnswer: true }), null);
  assert.equal(ex.offers.length, 0);
  assert.equal(markOf(ex, me), null);
  assert.equal(markOf(ex, behind), null);
});

test('showCoin: asking のオファーができ、見せた人に coin の印が付き、見せられた人は見せた人の側を向き途中になる', () => {
  const ex = createCoinExchange();
  const me = fighter(0, 100, 100, 'right');
  const npc = fighter(1, 110, 100, 'right');
  const offer = showCoin(ex, [me, npc], me, { autoAnswer: true });
  assert.equal(ex.offers.length, 1);
  assert.equal(offer.phase, OFFER_PHASES.asking);
  assert.equal(offer.from, me);
  assert.equal(offer.to, npc);
  assert.equal(offer.leftMs, COIN.decideMs);
  assert.equal(markOf(ex, me), 'coin');
  assert.equal(markOf(ex, npc), null);
  assert.equal(npc.facing, 'left');
  assert.equal(isEngaged(ex, npc), true);
  assert.equal(isEngaged(ex, me), true);
  assert.equal(askedBy(ex, npc), offer);
});

test('showCoin: やり取りの途中の人は見せられず、見せている途中の人も見せられない', () => {
  const ex = createCoinExchange();
  const me = fighter(0, 100, 100, 'right');
  const npc = fighter(1, 110, 100);
  const other = fighter(2, 80, 100, 'right');
  showCoin(ex, [me, npc, other], me, { autoAnswer: true });
  assert.equal(showCoin(ex, [me, npc, other], other, { autoAnswer: true }), null);
  assert.equal(showCoin(ex, [me, npc, other], me, { autoAnswer: true }), null);
  assert.equal(ex.offers.length, 1);
});

test('canAcceptFight: ちょうど割合・コイン1枚なら真、HP未満・スタミナ未満・コイン0枚のどれか1つで偽', () => {
  const p = fighter(1, 0, 0);
  p.hp = p.stats.maxHp * COIN.acceptHpRatio;
  p.stamina = p.stats.maxStamina * COIN.acceptStaminaRatio;
  p.coins = 1;
  assert.equal(canAcceptFight(p), true);
  assert.equal(canAcceptFight({ ...p, hp: p.hp - 1 }), false);
  assert.equal(canAcceptFight({ ...p, stamina: p.stamina - 1 }), false);
  assert.equal(canAcceptFight({ ...p, coins: 0 }), false);
});

test('コイン0枚: 0枚の人は showCoin が null、見せられている0枚の人は受けられず phase が変わらない', () => {
  const ex = createCoinExchange();
  const me = fighter(0, 100, 100, 'right');
  const npc = fighter(1, 110, 100);
  me.coins = 0;
  assert.equal(showCoin(ex, [me, npc], me, { autoAnswer: true }), null);
  assert.equal(ex.offers.length, 0);

  me.coins = 1;
  npc.coins = 0;
  const offer = showCoin(ex, [me, npc], me, { autoAnswer: false });
  assert.equal(answerOffer(ex, npc, true), false);
  assert.equal(offer.phase, OFFER_PHASES.asking);
});

test('answerOffer: 受けると accepted で二人が coin、断ると declined で断った人が refuse・見せた人は null、見せられていない人は偽', () => {
  const ex = createCoinExchange();
  const me = fighter(0, 100, 100, 'right');
  const npc = fighter(1, 110, 100);
  const bystander = fighter(2, 300, 300);
  const offer = showCoin(ex, [me, npc, bystander], me, { autoAnswer: false });
  assert.equal(answerOffer(ex, bystander, true), false);
  assert.equal(answerOffer(ex, me, true), false);
  assert.equal(offer.phase, OFFER_PHASES.asking);

  assert.equal(answerOffer(ex, npc, true), true);
  assert.equal(offer.phase, OFFER_PHASES.accepted);
  assert.equal(markOf(ex, me), 'coin');
  assert.equal(markOf(ex, npc), 'coin');

  const ex2 = createCoinExchange();
  const me2 = fighter(0, 100, 100, 'right');
  const npc2 = fighter(1, 110, 100);
  const offer2 = showCoin(ex2, [me2, npc2], me2, { autoAnswer: false });
  assert.equal(answerOffer(ex2, npc2, false), true);
  assert.equal(offer2.phase, OFFER_PHASES.declined);
  assert.equal(markOf(ex2, npc2), 'refuse');
  assert.equal(markOf(ex2, me2), null);
});

test('endFight: 勝った側が1枚増え負けた側が1枚減り、引き分けは増減なし。どちらもオファーが無くなる', () => {
  for (const winnerIndex of [0, 1, null]) {
    const ex = createCoinExchange();
    const me = fighter(0, 100, 100, 'right');
    const npc = fighter(1, 110, 100);
    const offer = showCoin(ex, [me, npc], me, { autoAnswer: false });
    answerOffer(ex, npc, true);
    beginFight(ex, offer);
    assert.equal(offer.phase, OFFER_PHASES.fighting);
    const winner = winnerIndex === null ? null : [me, npc][winnerIndex];
    endFight(ex, offer, winner);
    assert.equal(ex.offers.length, 0);
    assert.equal(isEngaged(ex, me), false);
    assert.equal(isEngaged(ex, npc), false);
    const gain = winnerIndex === 0 ? 1 : winnerIndex === 1 ? -1 : 0;
    assert.equal(me.coins, COIN.startCoins + gain);
    assert.equal(npc.coins, COIN.startCoins - gain);
  }
});
