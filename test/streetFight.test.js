/**
 * 責務: 街の上の NPC 同士のファイト（js/rules/streetFight.js）が、見せ合い・すべて進行中のファイトになること・進行と決着・
 * 決着の受け取り（コイン・書き戻し・暗転・順位・勝ち数と負け数）・地図から作った舞台と向き（街の位置は動かさない）を正しく行うことを確かめる。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { COIN } from '../js/tuning.js';
import { parseTownMap } from '../js/rules/townMap.js';
import { createTown, stepTown } from '../js/rules/town.js';
import { OFFER_PHASES, isEngaged, considerChallenge, considerChallengesAmong } from '../js/rules/coinExchange.js';
import { AWAY_REASONS, isAway, knockOut } from '../js/rules/living.js';
import { rankOf } from '../js/rules/ranking.js';
import { runAutoBattle } from '../js/rules/battleAuto.js';
import { startStreetFights, stepStreetFights, streetFighters, streetFightPairs } from '../js/rules/streetFight.js';
import { fastForwardTown } from '../js/rules/fastForward.js';
import { stageFromTown, townFacingAt } from '../js/rules/townStage.js';

/**
 * 歩く向きの入力なし。
 * @type {{ x: number, y: number }}
 */
const NONE = { x: 0, y: 0 };

/**
 * テストで1ティックに進める時間（ミリ秒。早回しの刻みと同じ）。
 * @type {number}
 */
const DT = 100;

/**
 * 検証用の開けた地図（歩道。192×96 ドット。プレイヤーの出発点 @ を1つ含む）。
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
 * 開けた地図の街を作る。
 * @param {number} seed 乱数の種
 * @param {number} npcCount NPC の人数
 * @returns {object} 街の状態
 */
function makeTown(seed, npcCount) {
  return createTown({ seed, npcCount, map: openMap(), territoryRects: wholeMapRects() });
}

/**
 * 二人の間に accepted のオファー（NPC 同士）を足す。二人は近くの決まった位置に置く。
 * @param {object} town 街の状態
 * @param {number} fromIndex 見せる人の people の添字
 * @param {number} toIndex 見せられる人の people の添字
 * @returns {{ from: object, to: object, offer: object }} 二人とオファー
 */
function addAccepted(town, fromIndex, toIndex) {
  const from = town.people[fromIndex];
  const to = town.people[toIndex];
  from.x = 100;
  from.y = 40;
  to.x = 120;
  to.y = 40;
  const offer = {
    from,
    to,
    phase: OFFER_PHASES.accepted,
    leftMs: 0,
    autoAnswer: true,
    approachMs: 0,
  };
  town.exchange.offers.push(offer);
  return { from, to, offer };
}

/**
 * 全員の勝ち数と負け数の合計（勝ち数の合計）を返す。勝敗がついたファイトの数に当たる。
 * @param {object} town 街の状態
 * @returns {number} 勝ち数の合計
 */
function totalWins(town) {
  return Object.values(town.ranking.records).reduce((sum, r) => sum + r.wins, 0);
}

/**
 * 条件が真になるまで stepTown を重ねる。
 * @param {object} town 街の状態（書き換える）
 * @param {function(): boolean} done 終わりの条件（毎ティックの後に調べる）
 * @param {number} maxTicks 回数の上限
 * @returns {number} 進めたティック数。上限までに終わらなければ -1
 */
function tickUntil(town, done, maxTicks) {
  for (let i = 1; i <= maxTicks; i += 1) {
    stepTown(town, NONE, DT);
    if (done()) return i;
  }
  return -1;
}

/**
 * 戦う人の材料（runAutoBattle に渡す形）。
 * @param {object[]} people 二人
 * @returns {object[]} 材料
 */
function materialOf(people) {
  return people.map((p) => ({ stats: p.stats, style: p.style, hp: p.hp }));
}

test('NPC 同士が見せ合い、受ければ進行中のファイトになり、決着すると HP の書き戻し・コイン・勝ち数と負け数・順位が起きる', () => {
  const town = makeTown(3, 3);
  const before = town.people.slice(1).map((p) => ({ coins: p.coins }));
  assert.ok(tickUntil(town, () => town.streetFights.length > 0, 6000) > 0, '進行中のファイトが始まっていない');
  assert.equal(totalWins(town), 0);
  const ticks = tickUntil(town, () => totalWins(town) > 0, 6000);
  assert.ok(ticks > 0, 'NPC 同士のファイトが決着していない');
  assert.equal(town.streetFights.length, 0);
  assert.equal(town.exchange.offers.filter((o) => o.phase === OFFER_PHASES.fighting || o.phase === OFFER_PHASES.accepted).length, 0);
  const coinsNow = town.people.slice(1).map((p) => p.coins);
  assert.equal(coinsNow.reduce((a, b) => a + b, 0), before.reduce((a, b) => a + b.coins, 0));
  assert.ok(coinsNow.some((c, i) => c !== before[i].coins));
  const records = Object.values(town.ranking.records);
  assert.equal(records.reduce((a, r) => a + r.wins, 0), 1);
  assert.equal(records.reduce((a, r) => a + r.losses, 0), 1);
});

test('startStreetFights: 受けた NPC 同士はすぐには決着せず、試合の経過時間がたつまで HP・コイン・順位・勝ち数と負け数が変わらず二人は動かない。決着したら runAutoBattle と同じ結果が反映される', () => {
  const town = makeTown(9, 3);
  const { from, to, offer } = addAccepted(town, 1, 2);
  // 見せられる側の最大HPを小さくして、HP 0 の暗転を確かめる。
  to.stats.maxHp = 1;
  to.hp = 1;
  const material = materialOf([from, to]);
  const rankBefore = [rankOf(town.ranking, from.id), rankOf(town.ranking, to.id)];
  const coinsBefore = [from.coins, to.coins];
  const hpBefore = [from.hp, to.hp];
  const spots = [from, to].map((p) => ({ x: p.x, y: p.y }));
  startStreetFights(town);
  assert.equal(town.streetFights.length, 1);
  assert.equal(offer.phase, OFFER_PHASES.fighting);
  const fight = town.streetFights[0];
  const expected = runAutoBattle({ fighters: material, seed: fight.seed, stage: fight.stage });
  assert.equal(from.facing, townFacingAt(fight.stage, 0));
  assert.equal(to.facing, townFacingAt(fight.stage, 1));
  // 残っている間は何も反映されない。
  let ticks = 0;
  while (town.streetFights.length > 0 && ticks < 3000) {
    assert.deepEqual([from.hp, to.hp], hpBefore);
    assert.deepEqual([from.coins, to.coins], coinsBefore);
    assert.equal(totalWins(town), 0);
    assert.deepEqual([from, to].map((p) => ({ x: p.x, y: p.y })), spots, '街の位置が動いた');
    stepStreetFights(town, DT);
    ticks += 1;
  }
  assert.equal(town.streetFights.length, 0, '決着していない');
  assert.ok(ticks > 1, '1ティックで決着した（時間がかかっていない）');
  assert.equal(from.hp, expected.fighters[0].hp);
  assert.equal(to.hp, expected.fighters[1].hp);
  assert.equal(town.exchange.offers.length, 0);
  assert.equal(to.hp <= 0, true, '見せられた側が倒れていない');
  assert.equal(isAway(to), true);
  assert.equal(to.away.reason, AWAY_REASONS.knockout);
  assert.equal(isAway(from), from.hp <= 0);
  assert.equal(expected.winner, 0);
  assert.equal(from.coins, coinsBefore[0] + 1);
  assert.equal(to.coins, coinsBefore[1] - 1);
  assert.equal(town.ranking.records[from.id].wins, 1);
  assert.equal(town.ranking.records[to.id].losses, 1);
  // 上位が下位に勝てば下位が1つ下がり、下位が上位に勝てば入れ替わる。
  if (rankBefore[0] > rankBefore[1]) {
    assert.equal(rankOf(town.ranking, from.id), rankBefore[1]);
    assert.equal(rankOf(town.ranking, to.id), rankBefore[0]);
  } else {
    assert.equal(rankOf(town.ranking, from.id), rankBefore[0]);
    assert.equal(rankOf(town.ranking, to.id), Math.min(rankBefore[1] + 1, town.ranking.order.length));
  }
});

test('早回し（fastForwardTown）で進めても、NPC 同士のファイトは進行中のファイトになって決着する', () => {
  const town = makeTown(5, 3);
  knockOut(town, town.player);
  let started = false;
  for (let i = 0; i < 6000 && totalWins(town) === 0; i += 1) {
    fastForwardTown(town, DT);
    if (town.streetFights.length > 0) started = true;
  }
  assert.equal(started, true, '進行中のファイトとして始まっていない');
  assert.ok(totalWins(town) > 0, '早回しで決着していない');
});

test('streetFighters: 各要素の side は組の中の添字（見せた側 0・見せられた側 1）で、ファイトが2つあっても組ごとに正しい', () => {
  const town = makeTown(11, 4);
  const first = addAccepted(town, 1, 2);
  const second = addAccepted(town, 4, 3);
  second.from.y = 70;
  second.to.y = 70;
  startStreetFights(town);
  const readout = streetFighters(town);
  assert.deepEqual(readout.map((e) => e.person), [first.from, first.to, second.from, second.to]);
  assert.deepEqual(readout.map((e) => e.side), [0, 1, 0, 1]);
});

test('startStreetFights: プレイヤーのいるオファーは扱わない', () => {
  const town = makeTown(9, 3);
  const offer = {
    from: town.player,
    to: town.people[1],
    phase: OFFER_PHASES.accepted,
    leftMs: 0,
    autoAnswer: true,
    approachMs: 0,
  };
  town.exchange.offers.push(offer);
  startStreetFights(town);
  assert.equal(offer.phase, OFFER_PHASES.accepted);
  assert.equal(town.streetFights.length, 0);
});

test('受けた NPC 同士は進行中のファイトになり、ティックを重ねると決着して、同じ材料・同じ種・同じ舞台の runAutoBattle と同じ結果を受け取る', () => {
  const town = makeTown(11, 3);
  const { from, to, offer } = addAccepted(town, 1, 2);
  const material = materialOf([from, to]);
  const coinsBefore = [from.coins, to.coins];
  const spots = [from, to].map((p) => ({ x: p.x, y: p.y }));
  startStreetFights(town);
  assert.deepEqual([from, to].map((p) => ({ x: p.x, y: p.y })), spots, '街の位置が動いた');
  assert.equal(town.streetFights.length, 1);
  assert.equal(offer.phase, OFFER_PHASES.fighting);
  assert.equal(isEngaged(town.exchange, from), true);
  const fight = town.streetFights[0];
  assert.deepEqual(fight.people, [from, to]);
  assert.deepEqual(fight.stage, stageFromTown(town.map, from, to));
  assert.equal(from.facing, townFacingAt(fight.stage, 0));
  assert.equal(to.facing, townFacingAt(fight.stage, 1));
  const expected = runAutoBattle({ fighters: material, seed: fight.seed, stage: fight.stage });
  const readout = streetFighters(town);
  assert.equal(readout.length, 2);
  assert.equal(readout[0].person, from);
  assert.equal(readout[1].person, to);
  assert.equal(readout[0].nowMs, 0);
  assert.equal(totalWins(town), 0);
  let ticks = 0;
  while (town.streetFights.length > 0 && ticks < 3000) {
    stepStreetFights(town, DT);
    ticks += 1;
  }
  assert.equal(town.streetFights.length, 0, '決着していない');
  assert.equal(from.hp, expected.fighters[0].hp);
  assert.equal(to.hp, expected.fighters[1].hp);
  assert.equal(town.exchange.offers.length, 0);
  if (expected.winner === null) {
    assert.deepEqual([from.coins, to.coins], coinsBefore);
    assert.equal(totalWins(town), 0);
  } else {
    const [w, l] = expected.winner === 0 ? [from, to] : [to, from];
    assert.equal(w.coins, COIN.startCoins + 1);
    assert.equal(l.coins, COIN.startCoins - 1);
    assert.equal(town.ranking.records[w.id].wins, 1);
    assert.equal(town.ranking.records[l.id].losses, 1);
  }
  for (const p of [from, to]) assert.equal(isAway(p), p.hp <= 0);
});

test('戦っている間、二人は歩かず、ほかの人のやり取りの相手にならない。決着まで続く', () => {
  const town = makeTown(13, 4);
  const { from, to, offer } = addAccepted(town, 1, 2);
  town.player.x = 110;
  town.player.y = 50;
  startStreetFights(town);
  assert.equal(town.streetFights.length, 1);
  const fight = town.streetFights[0];
  const spots = [from, to].map((p) => ({ x: p.x, y: p.y }));
  let ticks = 0;
  while (town.streetFights.includes(fight) && ticks < 3000) {
    stepTown(town, NONE, DT);
    ticks += 1;
    // ほかの組のファイトが同じティックに始まることがあるので、この組のファイトが残っている間だけ調べる。
    if (!town.streetFights.includes(fight)) break;
    assert.deepEqual([from, to].map((p) => ({ x: p.x, y: p.y })), spots, '戦っている二人が歩いた');
    for (const o of town.exchange.offers) {
      if (o === offer) continue;
      assert.ok(![o.from, o.to].some((p) => p === from || p === to), 'ほかのやり取りの相手になった');
    }
  }
  assert.equal(town.streetFights.includes(fight), false, '決着していない');
  assert.equal(town.exchange.offers.includes(offer), false);
});

test('streetFightPairs: 始まった NPC 同士のファイトの二人が1組として読め、決着すると読めなくなる', () => {
  const town = makeTown(11, 3);
  const { from, to } = addAccepted(town, 1, 2);
  assert.deepEqual(streetFightPairs(town), []);
  startStreetFights(town);
  assert.deepEqual(streetFightPairs(town), [[from.id, to.id]]);
  let ticks = 0;
  while (town.streetFights.length > 0 && ticks < 3000) {
    stepStreetFights(town, DT);
    ticks += 1;
  }
  assert.equal(town.streetFights.length, 0, '決着していない');
  assert.deepEqual(streetFightPairs(town), []);
});

test('streetFightPairs: 2組が戦っていれば別々の組として始まった順に読める', () => {
  const town = makeTown(11, 4);
  const first = addAccepted(town, 1, 2);
  const second = addAccepted(town, 3, 4);
  second.from.y = 70;
  second.to.y = 70;
  startStreetFights(town);
  assert.equal(town.streetFights.length, 2);
  assert.deepEqual(streetFightPairs(town), [
    [first.from.id, first.to.id],
    [second.from.id, second.to.id],
  ]);
});

test('戦っている二人は、確率が必ず当たる条件でも、ほかの人との見せ合いの相手にならない（戦っていなければなる）', () => {
  // perSec を大きくして、1ティックの確率が1以上（乱数に関わらず当たる）にする。
  const perSec = 1e6;
  const setup = (fighting) => {
    const town = makeTown(13, 4);
    const { from, to, offer } = addAccepted(town, 1, 2);
    const other = town.people[3];
    other.x = 110;
    other.y = 60;
    if (!fighting) town.exchange.offers.length = 0;
    else {
      startStreetFights(town);
      assert.equal(offer.phase, OFFER_PHASES.fighting, 'オファーが fighting になっていない');
    }
    return { town, from, to, other, offer };
  };
  const { town, from, to, other, offer } = setup(true);
  assert.equal(considerChallenge(town.exchange, other, from, town.rng, DT, { autoAnswer: true, perSec }), false);
  assert.equal(considerChallenge(town.exchange, to, other, town.rng, DT, { autoAnswer: true, perSec }), false);
  considerChallengesAmong(town.exchange, [from, to, other], town.rng, DT, { perSec });
  assert.deepEqual(town.exchange.offers, [offer], '戦っている二人にほかのオファーができた');
  const free = setup(false);
  considerChallengesAmong(free.town.exchange, [free.from, free.to, free.other], free.town.rng, DT, { perSec });
  assert.ok(free.town.exchange.offers.length > 0, '戦っていなければオファーができるはず');
});

test('stepTown で NPC 同士が見せ合ってファイトになり、決着する。プレイヤーがいなくても（早回し）NPC 同士のファイトが起きる', () => {
  const town = makeTown(5, 3);
  const ticks = tickUntil(town, () => town.streetFights.length > 0, 6000);
  assert.ok(ticks > 0, '画面の中のファイトが始まっていない');
  assert.equal(tickUntil(town, () => town.streetFights.length === 0, 6000) > 0, true);
  const away = makeTown(5, 3);
  knockOut(away, away.player);
  assert.ok(tickUntil(away, () => totalWins(away) > 0, 6000) > 0, 'プレイヤーがいない間にファイトが起きていない');
});

test('いない NPC は見せる側にも見せられる側にもならない', () => {
  const town = makeTown(5, 4);
  const absent = town.people[3];
  knockOut(town, absent);
  let sawOffer = false;
  for (let i = 0; i < 400; i += 1) {
    stepTown(town, NONE, DT);
    assert.equal(isAway(absent), true);
    for (const o of town.exchange.offers) {
      sawOffer = true;
      assert.ok(o.from !== absent && o.to !== absent, 'いない人がやり取りに加わった');
    }
  }
  assert.ok(sawOffer, '残りの NPC 同士のやり取りが起きていない');
});

test('相手の所持コインが0枚なら見せない', () => {
  const baseline = makeTown(3, 2);
  assert.ok(tickUntil(baseline, () => totalWins(baseline) > 0, 6000) > 0);
  const town = makeTown(3, 2);
  town.people[2].coins = 0;
  for (let i = 0; i < 1500; i += 1) {
    stepTown(town, NONE, DT);
    // プレイヤーに見せてくるオファーは別の判断（ここでは NPC 同士だけを見る）。
    const among = town.exchange.offers.filter((o) => o.from !== town.player && o.to !== town.player);
    assert.equal(among.length, 0);
  }
  assert.equal(totalWins(town), 0);
});

test('同じ種なら同じ結果になる', () => {
  const run = () => {
    const town = makeTown(21, 5);
    for (let i = 0; i < 3000; i += 1) stepTown(town, NONE, DT);
    return {
      records: town.ranking.records,
      order: town.ranking.order,
      people: town.people.map((p) => ({ x: p.x, y: p.y, hp: p.hp, coins: p.coins })),
    };
  };
  assert.deepEqual(run(), run());
});
