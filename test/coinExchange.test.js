/** 責務: コインのやり取り（js/rules/coinExchange.js）の、見せる相手の選び方・見せる・受ける条件・答える・コインの受け渡し・NPC が見せてくる判断（NPC 同士の組を含む）と1ティックの進行・やり取りの取り消し・目覚めの1枚を確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { COIN } from '../js/tuning.js';
import { createPerson } from '../js/rules/people.js';
import { createRng } from '../js/rules/rng.js';
import { parseTownMap } from '../js/rules/townMap.js';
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
  cancelOffersOf,
  giveWakeCoin,
  startApproach,
  considerChallenge,
  considerChallengesAmong,
  stepExchange,
} from '../js/rules/coinExchange.js';

/**
 * 戦う人を作る（HP は満タン、所持コインは COIN.startCoins）。
 * @param {number} id 番号
 * @param {number} x 足元のx
 * @param {number} y 足元のy
 * @param {'right'|'left'} [facing] 向き
 * @returns {object} 人
 */
function fighter(id, x, y, facing = 'right') {
  const stats = { maxHp: 100, power: 10 };
  return {
    ...createPerson({ id, x, y, look: 1, facing }),
    stats,
    hp: stats.maxHp,
    coins: COIN.startCoins,
  };
}

/**
 * いまの日（clock.js の dayOf の値）の代わり。断る呼び出しに渡す。
 * @type {number}
 */
const TODAY = 0;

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

test('canAcceptFight: ちょうど割合・コイン1枚なら真、HP未満・コイン0枚のどちらか1つで偽。スタミナの項目が無くても受けられる', () => {
  const p = fighter(1, 0, 0);
  p.hp = p.stats.maxHp * COIN.acceptHpRatio;
  p.coins = 1;
  assert.equal(canAcceptFight(p), true);
  assert.equal(canAcceptFight({ ...p, hp: p.hp - 1 }), false);
  assert.equal(canAcceptFight({ ...p, coins: 0 }), false);
  assert.equal('stamina' in p, false);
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
  assert.equal(answerOffer(ex2, npc2, false, TODAY), true);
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

test('cancelOffersOf: その人が from・to のオファー（approach・asking）が無くなり、ほかのオファーは残り、コインも cooldowns も変わらない', () => {
  const ex = createCoinExchange();
  const a = fighter(0, 100, 100);
  const b = fighter(1, 110, 100);
  const c = fighter(2, 300, 300);
  const d = fighter(3, 310, 300);
  const e = fighter(4, 500, 500);
  startApproach(ex, a, b, { autoAnswer: true });
  const other = showCoin(ex, [c, d], c, { autoAnswer: true });
  assert.equal(other.phase, OFFER_PHASES.asking);
  startApproach(ex, e, a, { autoAnswer: true });
  startApproach(ex, d, e, { autoAnswer: true });
  assert.equal(ex.offers.length, 4);
  const coinsBefore = [a, b, c, d, e].map((p) => p.coins);
  cancelOffersOf(ex, a);
  assert.equal(ex.offers.length, 2);
  assert.ok(ex.offers.every((o) => o.from !== a && o.to !== a));
  cancelOffersOf(ex, c);
  assert.equal(ex.offers.length, 1);
  assert.equal(ex.offers[0].from, d);
  assert.deepEqual([a, b, c, d, e].map((p) => p.coins), coinsBefore);
  assert.equal(ex.cooldowns.length, 0);
});

test('giveWakeCoin: 0枚の人は COIN.wakeCoins 枚になり、1枚以上の人は変わらない', () => {
  const poor = fighter(0, 0, 0);
  poor.coins = 0;
  giveWakeCoin(poor);
  assert.equal(poor.coins, COIN.wakeCoins);
  const rich = fighter(1, 0, 0);
  rich.coins = 3;
  giveWakeCoin(rich);
  assert.equal(rich.coins, 3);
});

/**
 * 乱数の代わり。next が常に 0 を返し、確率の判定が必ず通る。
 * @type {{ next: function(): number }}
 */
const ALWAYS = { next: () => 0 };

/**
 * 乱数の代わり。next が常に 1 に近い値を返し、確率の判定が通らない。
 * @type {{ next: function(): number }}
 */
const NEVER = { next: () => 0.999999 };

/**
 * 検証用の開けた地図（12列×6行、歩道。プレイヤーの出発点 @ を1つ含む）。
 * @returns {Readonly<object>} 地図
 */
function openMap() {
  return parseTownMap([',,,,,,,,,,,,', ',,,,,,,,,,,,', ',,,,,,,,,,,,', ',,,,@,,,,,,,', ',,,,,,,,,,,,', ',,,,,,,,,,,,']);
}

/**
 * 経過時間を刻みながら stepExchange を回す。
 * @param {object} ex 状態
 * @param {object} map 地図
 * @param {number} ms 合計時間（ミリ秒）
 * @param {number} [step] 1ティックの長さ
 * @returns {void}
 */
function run(ex, map, ms, step = 50) {
  for (let t = 0; t < ms; t += step) stepExchange(ex, map, step, TODAY);
}

/**
 * NPC がプレイヤーに近づいて asking になるまで進める。
 * @param {object} ex 状態
 * @param {object} map 地図
 * @param {object} offer オファー
 * @returns {void}
 */
function approachUntilAsking(ex, map, offer) {
  for (let i = 0; i < 400 && offer.phase === OFFER_PHASES.approach; i += 1) stepExchange(ex, map, 50, TODAY);
}

test('NPC が見せてくる流れ: 近づいて asking（NPC に coin）、受けると accepted で二人とも coin', () => {
  const ex = createCoinExchange();
  const map = openMap();
  const player = fighter(0, 100, 56);
  const npc = fighter(1, 60, 56);
  assert.equal(considerChallenge(ex, npc, player, ALWAYS, 50, { autoAnswer: false }), true);
  const offer = ex.offers[0];
  assert.equal(offer.phase, OFFER_PHASES.approach);
  assert.equal(markOf(ex, npc), null);
  assert.equal(isEngaged(ex, player), false);
  approachUntilAsking(ex, map, offer);
  assert.equal(offer.phase, OFFER_PHASES.asking);
  assert.equal(offer.leftMs, COIN.answerMs);
  assert.equal(markOf(ex, npc), 'coin');
  assert.equal(askedBy(ex, player), offer);
  assert.equal(answerOffer(ex, player, true), true);
  assert.equal(offer.phase, OFFER_PHASES.accepted);
  assert.equal(markOf(ex, npc), 'coin');
  assert.equal(markOf(ex, player), 'coin');
});

test('NPC が見せてくる流れ: 断ると declined、何もしないと answerMs の後に declined、refuseShowMs の後にオファーが無くなる。accepted にならない', () => {
  for (const mode of ['refuse', 'timeout']) {
    const ex = createCoinExchange();
    const map = openMap();
    const player = fighter(0, 100, 56);
    const npc = fighter(1, 60, 56);
    considerChallenge(ex, npc, player, ALWAYS, 50, { autoAnswer: false });
    const offer = ex.offers[0];
    approachUntilAsking(ex, map, offer);
    if (mode === 'refuse') {
      assert.equal(answerOffer(ex, player, false, TODAY), true);
    } else {
      run(ex, map, COIN.answerMs - 50);
      assert.equal(offer.phase, OFFER_PHASES.asking);
      run(ex, map, 50);
    }
    assert.equal(offer.phase, OFFER_PHASES.declined);
    assert.equal(markOf(ex, player), 'refuse');
    assert.equal(markOf(ex, npc), null);
    run(ex, map, COIN.refuseShowMs - 50);
    assert.equal(ex.offers.length, 1);
    run(ex, map, 50);
    assert.equal(ex.offers.length, 0);
    assert.notEqual(offer.phase, OFFER_PHASES.accepted);
  }
});

test('断った後のしばらくの間は同じ NPC が見せてこず、過ぎると見せてくる', () => {
  const ex = createCoinExchange();
  const map = openMap();
  const player = fighter(0, 100, 56);
  const npc = fighter(1, 60, 56);
  considerChallenge(ex, npc, player, ALWAYS, 50, { autoAnswer: false });
  approachUntilAsking(ex, map, ex.offers[0]);
  answerOffer(ex, player, false, TODAY);
  run(ex, map, COIN.refuseShowMs);
  assert.equal(ex.offers.length, 0);
  npc.x = 60;
  run(ex, map, COIN.refuseCooldownMs - COIN.refuseShowMs - 50);
  assert.equal(considerChallenge(ex, npc, player, ALWAYS, 50, { autoAnswer: false }), false);
  run(ex, map, 100);
  assert.equal(considerChallenge(ex, npc, player, ALWAYS, 50, { autoAnswer: false }), true);
});

test('見せてこない: 受ける条件を欠く NPC・コイン0枚の NPC・コイン0枚のプレイヤー・遠い NPC・誰かが近づいている相手', () => {
  const player = fighter(0, 100, 56);
  const tryChallenge = (ex, npc, target = player) => considerChallenge(ex, npc, target, ALWAYS, 50, { autoAnswer: false });

  const lowHp = fighter(1, 60, 56);
  lowHp.hp = lowHp.stats.maxHp * COIN.acceptHpRatio - 1;
  assert.equal(tryChallenge(createCoinExchange(), lowHp), false);

  const noCoin = fighter(1, 60, 56);
  noCoin.coins = 0;
  assert.equal(tryChallenge(createCoinExchange(), noCoin), false);

  const poorPlayer = fighter(0, 100, 56);
  poorPlayer.coins = 0;
  assert.equal(tryChallenge(createCoinExchange(), fighter(1, 60, 56), poorPlayer), false);

  const far = fighter(1, 100 - COIN.noticeDots - 1, 56);
  assert.equal(tryChallenge(createCoinExchange(), far), false);

  const ex = createCoinExchange();
  assert.equal(tryChallenge(ex, fighter(1, 60, 56)), true);
  assert.equal(tryChallenge(ex, fighter(2, 140, 56)), false);
  assert.equal(ex.offers.length, 1);
});

test('見せてこない条件を欠くときは乱数を引かず、満たすときは1回だけ引く。外れる乱数なら近づかない', () => {
  let draws = 0;
  const counting = { next: () => { draws += 1; return 0; } };
  const player = fighter(0, 100, 56);
  const noCoin = fighter(1, 60, 56);
  noCoin.coins = 0;
  considerChallenge(createCoinExchange(), noCoin, player, counting, 50, { autoAnswer: false });
  assert.equal(draws, 0);
  const ex = createCoinExchange();
  assert.equal(considerChallenge(ex, fighter(1, 60, 56), player, counting, 50, { autoAnswer: false }), true);
  assert.equal(draws, 1);
  assert.equal(considerChallenge(createCoinExchange(), fighter(1, 60, 56), player, NEVER, 50, { autoAnswer: false }), false);
});

test('プレイヤーが見せて NPC が自分で決める: 受ける条件を満たす NPC は decideMs の後に accepted、欠く NPC は declined', () => {
  for (const ok of [true, false]) {
    const ex = createCoinExchange();
    const map = openMap();
    const me = fighter(0, 100, 56, 'right');
    const npc = fighter(1, 110, 56);
    if (!ok) npc.coins = 0;
    const offer = showCoin(ex, [me, npc], me, { autoAnswer: true });
    run(ex, map, COIN.decideMs - 50);
    assert.equal(offer.phase, OFFER_PHASES.asking);
    run(ex, map, 50);
    assert.equal(offer.phase, ok ? OFFER_PHASES.accepted : OFFER_PHASES.declined);
    assert.equal(markOf(ex, npc), ok ? 'coin' : 'refuse');
  }
});

test('近づいている途中の NPC にプレイヤーが見せると、近づきが取り除かれ、その NPC への asking のオファーになる', () => {
  const ex = createCoinExchange();
  const map = openMap();
  const player = fighter(0, 100, 56, 'left');
  const npc = fighter(1, 80, 56);
  considerChallenge(ex, npc, player, ALWAYS, 50, { autoAnswer: false });
  assert.equal(ex.offers[0].phase, OFFER_PHASES.approach);
  const offer = showCoin(ex, [player, npc], player, { autoAnswer: true });
  assert.notEqual(offer, null);
  assert.equal(ex.offers.length, 1);
  assert.equal(offer.from, player);
  assert.equal(offer.to, npc);
  assert.equal(offer.phase, OFFER_PHASES.asking);
  run(ex, map, COIN.decideMs);
  assert.equal(offer.phase, OFFER_PHASES.accepted);
});

/**
 * 検証用の壁の地図（12列×6行、列8が置き物の壁。test/npcWander.test.js の wallMap と同じ形）。
 * @returns {Readonly<object>} 地図
 */
function wallMap() {
  return parseTownMap([
    ',,,,,,,,u,,,',
    ',,,,,,,,u,,,',
    ',,,,,,,,u,,,',
    ',,,,,@,,u,,,',
    ',,,,,,,,u,,,',
    ',,,,,,,,u,,,',
  ]);
}

test('近づけない（壁の向こう）ときは approachMaxMs の後にオファーが無くなり、組にしばらく見せない時間が付く', () => {
  const ex = createCoinExchange();
  const map = wallMap();
  const npc = fighter(1, 100, 56);
  const player = fighter(0, 150, 56);
  assert.equal(considerChallenge(ex, npc, player, ALWAYS, 50, { autoAnswer: false }), true);
  const offer = ex.offers[0];
  run(ex, map, COIN.approachMaxMs - 50);
  assert.equal(ex.offers.length, 1);
  assert.equal(offer.phase, OFFER_PHASES.approach);
  run(ex, map, 100);
  assert.equal(ex.offers.length, 0);
  assert.equal(isEngaged(ex, npc), false);
  assert.equal(considerChallenge(ex, npc, player, ALWAYS, 50, { autoAnswer: false }), false);
});

test('同じ種の乱数で同じ人たちに considerChallenge と stepExchange を同じ回数呼ぶと、オファーの並びが同じになる', () => {
  /**
   * 同じ種で一定回数回し、オファーの並び（from の番号・to の番号・phase）を集める。
   * @param {number} seed 乱数の種
   * @returns {Array<Array<string>>} ティックごとのオファーの並び
   */
  function trace(seed) {
    const ex = createCoinExchange();
    const map = openMap();
    const rng = createRng(seed);
    const people = [fighter(0, 100, 56), fighter(1, 60, 56), fighter(2, 140, 56), fighter(3, 80, 40)];
    const rows = [];
    for (let i = 0; i < 300; i += 1) {
      for (const a of people) {
        for (const b of people) {
          considerChallenge(ex, a, b, rng, 2000, { autoAnswer: true });
        }
      }
      stepExchange(ex, map, 50, TODAY);
      rows.push(ex.offers.map((o) => `${o.from.id}>${o.to.id}:${o.phase}`));
    }
    return rows;
  }
  const first = trace(7);
  assert.ok(first.some((r) => r.length > 0));
  assert.deepEqual(trace(7), first);
});

test('considerChallenge: perSec を渡すとその頻度で判断され、省略すると COIN.challengePerSec になる', () => {
  const a = fighter(0, 100, 56);
  // dt 1000 ms で確率は perSec そのもの。境目は乱数の値で確かめる。
  const justBelow = { next: () => 0.3 - 1e-9 };
  const justAbove = { next: () => 0.3 };
  assert.equal(considerChallenge(createCoinExchange(), fighter(1, 60, 56), a, justBelow, 1000, { autoAnswer: true, perSec: 0.3 }), true);
  assert.equal(considerChallenge(createCoinExchange(), fighter(1, 60, 56), a, justAbove, 1000, { autoAnswer: true, perSec: 0.3 }), false);
  const defBelow = { next: () => COIN.challengePerSec - 1e-9 };
  const defAbove = { next: () => COIN.challengePerSec };
  assert.equal(considerChallenge(createCoinExchange(), fighter(1, 60, 56), a, defBelow, 1000, { autoAnswer: true }), true);
  assert.equal(considerChallenge(createCoinExchange(), fighter(1, 60, 56), a, defAbove, 1000, { autoAnswer: true }), false);
});

test('considerChallengesAmong: 条件を満たす NPC 同士の組に近づきが始まり、autoAnswer は真', () => {
  const ex = createCoinExchange();
  const a = fighter(1, 60, 56);
  const b = fighter(2, 100, 56);
  considerChallengesAmong(ex, [a, b], ALWAYS, 50, { perSec: 1 });
  assert.equal(ex.offers.length, 1);
  assert.equal(ex.offers[0].from, a);
  assert.equal(ex.offers[0].to, b);
  assert.equal(ex.offers[0].phase, OFFER_PHASES.approach);
  assert.equal(ex.offers[0].autoAnswer, true);
});

test('considerChallengesAmong: 見せられる人の所持コインが0枚なら見せない・見せる人が受ける条件を欠けば見せない', () => {
  const poor = fighter(2, 100, 56);
  poor.coins = 0;
  const ex1 = createCoinExchange();
  considerChallengesAmong(ex1, [fighter(1, 60, 56), poor], ALWAYS, 50, { perSec: 1 });
  assert.equal(ex1.offers.length, 0);

  const weak = fighter(1, 60, 56);
  weak.hp = weak.stats.maxHp * COIN.acceptHpRatio - 1;
  const ex2 = createCoinExchange();
  considerChallengesAmong(ex2, [weak, fighter(2, 100, 56)], ALWAYS, 50, { perSec: 1 });
  // 弱い人は見せる側にならないが、見せられる側にはなれる（もう一人が見せる）
  assert.equal(ex2.offers.length, 1);
  assert.equal(ex2.offers[0].from.id, 2);
  assert.equal(ex2.offers[0].to, weak);
});

test('considerChallengesAmong: やり取りの途中の人は見せる側にも見せられる側にも選ばれない', () => {
  const ex = createCoinExchange();
  const busy = fighter(1, 60, 56);
  const other = fighter(2, 100, 56);
  const third = fighter(3, 140, 56);
  startApproach(ex, busy, fighter(9, 0, 0), { autoAnswer: true });
  considerChallengesAmong(ex, [busy, other, third], ALWAYS, 50, { perSec: 1 });
  const fresh = ex.offers.filter((o) => o.from !== busy);
  assert.ok(fresh.length >= 1);
  for (const o of fresh) {
    assert.notEqual(o.from, busy);
    assert.notEqual(o.to, busy);
  }
});

test('considerChallengesAmong: 近づき始めた見せる人の残りの組は回さない（見せる人1人につき最大1つ）', () => {
  const ex = createCoinExchange();
  const a = fighter(1, 60, 56);
  const people = [a, fighter(2, 80, 56), fighter(3, 100, 56), fighter(4, 120, 56)];
  considerChallengesAmong(ex, people, ALWAYS, 50, { perSec: 1 });
  for (const p of people) assert.ok(ex.offers.filter((o) => o.from === p).length <= 1);
  assert.equal(ex.offers.filter((o) => o.from === a).length, 1);
});

test('considerChallengesAmong: 距離が noticeDots を超える組は乱数を引かず、以内の組は引く', () => {
  let draws = 0;
  const counting = { next: () => { draws += 1; return 0.999999; } };
  const ex = createCoinExchange();
  considerChallengesAmong(ex, [fighter(1, 0, 56), fighter(2, COIN.noticeDots + 1, 56)], counting, 50, { perSec: 1 });
  assert.equal(draws, 0);
  considerChallengesAmong(ex, [fighter(1, 0, 56), fighter(2, COIN.noticeDots, 56)], counting, 50, { perSec: 1 });
  assert.equal(draws, 2);
});

test('considerChallengesAmong: 同じ並び・同じ種なら同じ結果になる', () => {
  /**
   * 同じ種で何度か回し、オファーの並びを集める。
   * @param {number} seed 乱数の種
   * @returns {string[]} オファーの並び
   */
  function trace(seed) {
    const ex = createCoinExchange();
    const rng = createRng(seed);
    const people = [fighter(0, 100, 56), fighter(1, 60, 56), fighter(2, 140, 56), fighter(3, 80, 40)];
    const rows = [];
    for (let i = 0; i < 40; i += 1) {
      considerChallengesAmong(ex, people, rng, 2000, { perSec: 0.5 });
      rows.push(ex.offers.map((o) => `${o.from.id}>${o.to.id}`).join(','));
    }
    return rows;
  }
  const first = trace(3);
  assert.ok(first.some((r) => r.length > 0));
  assert.deepEqual(trace(3), first);
});

test('considerChallenge: mayApproach が偽の組は必ず当たる確率でも近づかず乱数を引かない。真・省略なら今までどおり', () => {
  let draws = 0;
  const counting = { next: () => { draws += 1; return 0; } };
  const player = fighter(0, 100, 56);
  const ex = createCoinExchange();
  const npc = fighter(1, 60, 56);
  assert.equal(considerChallenge(ex, npc, player, counting, 50, { autoAnswer: false, mayApproach: () => false }), false);
  assert.equal(draws, 0);
  assert.equal(ex.offers.length, 0);
  let asked = null;
  const yes = (c, t) => { asked = [c, t]; return true; };
  assert.equal(considerChallenge(ex, npc, player, counting, 50, { autoAnswer: false, mayApproach: yes }), true);
  assert.deepEqual(asked, [npc, player]);
  assert.equal(draws, 1);
  assert.equal(considerChallenge(createCoinExchange(), fighter(2, 60, 56), player, counting, 50, { autoAnswer: false }), true);
  assert.equal(draws, 2);
});

test('considerChallenge: mayApproach は乱数の前の安い条件を外した後にしか呼ばれない', () => {
  let calls = 0;
  const spy = () => { calls += 1; return true; };
  const player = fighter(0, 1000, 56);
  considerChallenge(createCoinExchange(), fighter(1, 60, 56), player, ALWAYS, 50, { autoAnswer: false, mayApproach: spy });
  assert.equal(calls, 0);
});

test('considerChallengesAmong: mayApproach が偽の組には近づかず乱数を引かず、真の組には近づく', () => {
  let draws = 0;
  const counting = { next: () => { draws += 1; return 0; } };
  const a = fighter(1, 60, 56);
  const b = fighter(2, 100, 56);
  const ex = createCoinExchange();
  considerChallengesAmong(ex, [a, b], counting, 50, { perSec: 1, mayApproach: () => false });
  assert.equal(ex.offers.length, 0);
  assert.equal(draws, 0);
  considerChallengesAmong(ex, [a, b], counting, 50, { perSec: 1, mayApproach: (c) => c === a });
  assert.equal(ex.offers.length, 1);
  assert.equal(ex.offers[0].from, a);
  assert.equal(draws, 1);
});

/**
 * 答えを待つ人（player）に NPC が見せて、V（answerOffer）か時間切れで断られた後の状態を作る。
 * 断った後に cooldowns を空にする（しばらく見せない時間が切れたのと同じ）。
 * @param {'refuse'|'timeout'} mode 断り方
 * @param {number} [today] 断った日
 * @returns {{ex: object, map: object, player: object, npc: object}} 状態と人
 */
function refusedByPlayer(mode, today = TODAY) {
  const ex = createCoinExchange();
  const map = openMap();
  const player = fighter(0, 100, 56);
  const npc = fighter(1, 60, 56);
  considerChallenge(ex, npc, player, ALWAYS, 50, { autoAnswer: false });
  approachUntilAsking(ex, map, ex.offers[0]);
  if (mode === 'refuse') answerOffer(ex, player, false, today);
  else stepExchange(ex, map, COIN.answerMs, today);
  ex.offers = [];
  ex.cooldowns = [];
  return { ex, map, player, npc };
}

/**
 * 答えを待つ人に見せてくる判断を today つきで呼ぶ。
 * @param {object} ex 状態
 * @param {object} npc 見せる人
 * @param {object} player 見せられる人
 * @param {number} [today] いまの日（省略すると覚えを見ない）
 * @param {object} [rng] 乱数
 * @returns {boolean} 近づき始めたら真
 */
function challengeToday(ex, npc, player, today, rng = ALWAYS) {
  return considerChallenge(ex, npc, player, rng, 50, { autoAnswer: false, today });
}

test('断られた覚え: V でも時間切れでも、その日のうちは見せてこず、日が変わると見せてくる。覚えは1つ', () => {
  for (const mode of ['refuse', 'timeout']) {
    const { ex, player, npc } = refusedByPlayer(mode);
    assert.deepEqual(ex.refusals, [{ fromId: npc.id, toId: player.id, day: TODAY }]);
    assert.equal(challengeToday(ex, npc, player, TODAY), false);
    assert.equal(challengeToday(ex, npc, player, TODAY + 1), true);
  }
});

test('断られた覚え: 断られていないほかの NPC は同じ日でも見せてくる', () => {
  const { ex, player } = refusedByPlayer('refuse');
  const other = fighter(2, 60, 56);
  assert.equal(challengeToday(ex, other, player, TODAY), true);
});

test('断られた覚え: today を省略した considerChallenge は覚えを見ない', () => {
  const { ex, player, npc } = refusedByPlayer('refuse');
  assert.equal(challengeToday(ex, npc, player, undefined), true);
});

test('断られた覚え: 覚えのある組は乱数を引かず、mayApproach も呼ばない', () => {
  const { ex, player, npc } = refusedByPlayer('timeout');
  let draws = 0;
  let asked = 0;
  const counting = { next: () => { draws += 1; return 0; } };
  const result = considerChallenge(ex, npc, player, counting, 50, {
    autoAnswer: false,
    today: TODAY,
    mayApproach: () => { asked += 1; return true; },
  });
  assert.equal(result, false);
  assert.equal(draws, 0);
  assert.equal(asked, 0);
});

test('断られた覚え: autoAnswer が真のオファー（NPC 同士）の断りでは覚えが付かず、refuseCooldownMs だけが付く', () => {
  const ex = createCoinExchange();
  const map = openMap();
  const a = fighter(1, 60, 56);
  const b = fighter(2, 100, 56);
  b.hp = b.stats.maxHp * COIN.acceptHpRatio - 1;
  const offer = showCoin(ex, [a, b], a, { autoAnswer: true });
  assert.equal(offer.phase, OFFER_PHASES.asking);
  stepExchange(ex, map, COIN.decideMs);
  assert.equal(offer.phase, OFFER_PHASES.declined);
  assert.deepEqual(ex.refusals, []);
  assert.equal(ex.cooldowns.length, 1);
  assert.equal(ex.cooldowns[0].leftMs, COIN.refuseCooldownMs);
});

test('断られた覚え: 同じ NPC が別の日にまた断られると、覚えは1つのまま day が新しい日になる', () => {
  const { ex, map, player, npc } = refusedByPlayer('refuse');
  considerChallenge(ex, npc, player, ALWAYS, 50, { autoAnswer: false });
  approachUntilAsking(ex, map, ex.offers[0]);
  answerOffer(ex, player, false, TODAY + 2);
  assert.deepEqual(ex.refusals, [{ fromId: npc.id, toId: player.id, day: TODAY + 2 }]);
});

test('断られた覚え: 答えを待つオファーを today なしで断ると Error、autoAnswer が真のオファーの断りは today なしでも Error にならない', () => {
  const ex = createCoinExchange();
  const map = openMap();
  const me = fighter(0, 100, 56);
  const npc = fighter(1, 60, 56);
  showCoin(ex, [me, npc], npc, { autoAnswer: false });
  assert.throws(() => answerOffer(ex, me, false), /today/);

  const ex2 = createCoinExchange();
  const npc2 = fighter(1, 60, 56);
  const me2 = fighter(0, 100, 56);
  showCoin(ex2, [me2, npc2], npc2, { autoAnswer: false });
  assert.throws(() => stepExchange(ex2, map, COIN.answerMs), /today/);

  const ex3 = createCoinExchange();
  const a = fighter(1, 60, 56);
  const b = fighter(2, 100, 56);
  b.hp = b.stats.maxHp * COIN.acceptHpRatio - 1;
  showCoin(ex3, [a, b], a, { autoAnswer: true });
  assert.doesNotThrow(() => stepExchange(ex3, map, COIN.decideMs));
  assert.deepEqual(ex3.refusals, []);
});
