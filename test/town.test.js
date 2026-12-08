/**
 * 責務: 街の状態（js/rules/town.js）の作り方・進め方（同じ種で同じ動き・立てる所だけを歩く・プレイヤーの歩き・戦う人の項目・コインのやり取り・戦闘の材料の取り出しと結果の受け取り）に加え、
 * 時刻・暮らし（書き戻し・暗転・いない人・食べる・寝る・Z の操作・NPC の一日の予定）が街のティックにつながっていることを確かめる。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { CLOCK, COIN, LIVING, NPC, NPC_SMARTS, PERSON, TERRITORY } from '../js/tuning.js';
import { isInTerritory, mustReturnToTerritory } from '../js/rules/territory.js';
import { NPC_NAMES, PLAYER_NAME } from '../js/rules/roster.js';
import { TOWN_MAP, parseTownMap } from '../js/rules/townMap.js';
import { canStand } from '../js/rules/walkable.js';
import { stageToTown } from '../js/rules/townStage.js';
import { footRange } from '../js/rules/battleStage.js';
import { playerStats } from '../js/rules/fighterStats.js';
import { OFFER_PHASES, approachingTo, askedBy, isEngaged, showCoin, startApproach } from '../js/rules/coinExchange.js';
import { PERIODS, clockReading, dayOf, periodOf, hoursToMs, periodStamp } from '../js/rules/clock.js';
import { fastForwardTown } from '../js/rules/fastForward.js';
import { AWAY_REASONS, isAway, knockOut, msUntilReturn } from '../js/rules/living.js';
import { rankOf, rankCount } from '../js/rules/ranking.js';
import {
  createTown,
  stepTown,
  playerAct,
  playerPresentCoin,
  playerRefuseCoin,
  beginPlayerFight,
  endPlayerFight,
  advanceTownClockInFight,
} from '../js/rules/town.js';

/**
 * 1ティックの経過時間（ミリ秒。60 コマ／秒）。
 * @type {number}
 */
const DT = 1000 / 60;

/**
 * 歩く向きの入力なし（プレイヤーを歩かせない）。
 * @type {{ x: number, y: number }}
 */
const NONE = { x: 0, y: 0 };

/**
 * 全員の位置を並べた配列にする（比べる用）。
 * @param {object} town 街の状態
 * @returns {number[][]} [x, y] の配列
 */
function positions(town) {
  return town.people.map((p) => [p.x, p.y]);
}

test('createTown: 人数は npcCount に従い、プレイヤーが先頭で playerStart にいる', () => {
  const town = createTown({ seed: 1, npcCount: 5 });
  assert.equal(town.people.length, 6);
  assert.equal(town.people[0], town.player);
  assert.equal(town.player.id, 0);
  assert.equal(town.player.look, 0);
  assert.equal(town.player.x, TOWN_MAP.playerStart.x);
  assert.equal(town.player.y, TOWN_MAP.playerStart.y);
  town.people.slice(1).forEach((p, i) => {
    assert.equal(p.id, i + 1);
    assert.equal(p.look, i + 1);
    assert.ok(canStand(town.map, p.x, p.y));
  });
  assert.equal(createTown({ seed: 1 }).people.length, NPC.count + 1);
  assert.equal(createTown({ seed: 1, npcCount: 0 }).people.length, 1);
});

test('createTown: 本番の地図では、どの NPC も自分の縄張りの中に始まり、縄張りの数は TERRITORY.rects と同じ', () => {
  const town = createTown({ seed: 1 });
  assert.equal(town.territories.length, TERRITORY.rects.length);
  for (const npc of town.people.slice(1)) {
    const territory = town.territories[npc.territory.index];
    assert.ok(isInTerritory(town.map, territory, npc), `NPC ${npc.id} が縄張り ${npc.territory.index} の外`);
  }
});

test('同じ種の街は同じ入力で同じ動きになり、違う種では違う', () => {
  const a = createTown({ seed: 7 });
  const b = createTown({ seed: 7 });
  const c = createTown({ seed: 8 });
  const input = { x: 1, y: 0 };
  for (let i = 0; i < 600; i += 1) {
    stepTown(a, input, DT);
    stepTown(b, input, DT);
    stepTown(c, input, DT);
  }
  assert.deepEqual(positions(a), positions(b));
  assert.notDeepEqual(positions(a), positions(c));
});

test('本番の地図で NPC.count 人を 3 分進めても、毎ティック全員が立てる所にいて、NPC は動く', () => {
  const town = createTown({ seed: 123 });
  const starts = positions(town);
  const moved = new Array(town.people.length).fill(false);
  const ticks = Math.round((3 * 60 * 1000) / DT);
  for (let t = 0; t < ticks; t += 1) {
    stepTown(town, NONE, DT);
    town.people.forEach((p, i) => {
      assert.ok(canStand(town.map, p.x, p.y), `tick ${t} person ${i} (${p.x}, ${p.y})`);
      if (p.x !== starts[i][0] || p.y !== starts[i][1]) moved[i] = true;
    });
  }
  for (let i = 1; i < moved.length; i += 1) assert.ok(moved[i], `NPC ${i} が動いていない`);
  assert.equal(moved[0], false, '入力が無ければプレイヤーは動かない');
});

test('stepTown: プレイヤーが入力の向きに PERSON.walkSpeed で歩く', () => {
  const town = createTown({ seed: 3, npcCount: 0 });
  const x0 = town.player.x;
  const y0 = town.player.y;
  for (let i = 0; i < 6; i += 1) stepTown(town, { x: -1, y: 0 }, 100);
  assert.ok(Math.abs(town.player.x - (x0 - PERSON.walkSpeed * 0.6)) < 1e-6);
  assert.equal(town.player.y, y0);
  assert.equal(town.player.facing, 'left');
  assert.equal(town.player.moving, true);
  stepTown(town, NONE, 100);
  assert.equal(town.player.moving, false);
});

/**
 * 検証用の開けた地図（12列×6行、歩道。プレイヤーの出発点 @ を1つ含む）。
 * @returns {Readonly<object>} 地図
 */
function openMap() {
  return parseTownMap([',,,,,,,,,,,,', ',,,,,,,,,,,,', ',,,,,,,,,,,,', ',,,,@,,,,,,,', ',,,,,,,,,,,,', ',,,,,,,,,,,,']);
}

/**
 * 開けた地図の全体を覆う縄張りの四角を5つ作る（小さな地図の街の createTown に territoryRects として渡す。どの NPC も地図のどこにでも置かれる）。
 * @returns {{ colMin: number, colMax: number, rowMin: number, rowMax: number }[]} 地図全体の四角 5つ
 */
function wholeMapRects() {
  return Array.from({ length: 5 }, () => ({ colMin: 0, colMax: 11, rowMin: 0, rowMax: 5 }));
}

/**
 * 開けた地図に NPC を作り、1人目をプレイヤーの右の見せられる距離に置く（プレイヤーは右向き）。
 * @param {number} [seed] 街の種（省略時は 5）
 * @param {number} [npcCount] NPC の数（省略時は 1）
 * @returns {object} 街の状態
 */
function townWithNeighbor(seed = 5, npcCount = 1) {
  const town = createTown({ seed, npcCount, map: openMap(), territoryRects: wholeMapRects() });
  const npc = town.people[1];
  npc.x = town.player.x + COIN.showRangeDots / 4;
  npc.y = town.player.y;
  town.player.facing = 'right';
  return town;
}

/**
 * 見せて受けられ、戦闘の材料を取り出した街を作る。
 * @param {number} [seed] 街の種（省略時は 5）
 * @param {number} [npcCount] NPC の数（省略時は 1）
 * @returns {{ town: object, npc: object, fight: object }} 街・相手・戦闘の材料
 */
function townInFight(seed = 5, npcCount = 1) {
  const town = townWithNeighbor(seed, npcCount);
  const npc = town.people[1];
  playerPresentCoin(town);
  const ticks = Math.ceil(COIN.decideMs / DT) + 1;
  for (let i = 0; i < ticks; i += 1) stepTown(town, NONE, DT);
  const fight = beginPlayerFight(town);
  return { town, npc, fight };
}

/**
 * endPlayerFight に渡す結果の fighters を作る（終わりの x は舞台の始まりの立ち位置のまま）。
 * @param {{ setup: { stage: { startXs: number[] } } }} fight beginPlayerFight の結果
 * @param {number[]} hps 二人の残りの HP（添字 0 がプレイヤー）
 * @returns {{ hp: number, x: number }[]} 結果の fighters
 */
function endFighters(fight, hps) {
  const xs = fight.setup.stage.startXs;
  return [
    { hp: hps[0], x: xs[0] },
    { hp: hps[1], x: xs[1] },
  ];
}

/**
 * endPlayerFight に渡す結果の fighters を作る。終わりの x は始まりの立ち位置から数ドット離れた方へずらす（左の人は左へ、右の人は右へ）。
 * ずらした x が footRange の中に入ることも確かめる（書き戻しが戦闘の前の位置と区別できるようにするため）。
 * @param {{ setup: { stage: { startXs: number[], left: number, right: number } } }} fight beginPlayerFight の結果
 * @param {number[]} hps 二人の残りの HP（添字 0 がプレイヤー）
 * @returns {{ hp: number, x: number }[]} 結果の fighters
 */
function movedFighters(fight, hps) {
  const stage = fight.setup.stage;
  const xs = stage.startXs;
  const shift = 4;
  const leftIndex = xs[0] <= xs[1] ? 0 : 1;
  const ends = xs.slice();
  ends[leftIndex] -= shift;
  ends[1 - leftIndex] += shift;
  const range = footRange(stage);
  for (const x of ends) assert.ok(x >= range.min && x <= range.max, `終わりの x ${x} が範囲の中`);
  return [
    { hp: hps[0], x: ends[0] },
    { hp: hps[1], x: ends[1] },
  ];
}

/**
 * 街の中のオファーの並びを (from の id, to の id, phase) の配列にする。
 * @param {object} town 街の状態
 * @returns {Array<[number, number, string]>} オファーの並び
 */
function offerList(town) {
  return town.exchange.offers.map((o) => [o.from.id, o.to.id, o.phase]);
}

test('createTown: 全員が所持コイン・満タンの HP を持ち（スタミナの項目は持たない）、プレイヤーは playerStats、NPC は stats と style を持つ。同じ種なら同じ', () => {
  const town = createTown({ seed: 11 });
  for (const p of town.people) {
    assert.equal(p.coins, COIN.startCoins);
    assert.equal(p.hp, p.stats.maxHp);
    assert.equal('stamina' in p, false);
  }
  assert.deepEqual(town.player.stats, playerStats());
  for (const p of town.people.slice(1)) {
    assert.ok(p.stats);
    assert.ok(p.style);
  }
  const other = createTown({ seed: 11 });
  town.people.slice(1).forEach((p, i) => {
    assert.deepEqual(p.stats, other.people[i + 1].stats);
    assert.deepEqual(p.style, other.people[i + 1].style);
  });
});

test('playerPresentCoin → stepTown: 見せた NPC が止まったまま受けて、beginPlayerFight が戦闘の材料を一度だけ返す', () => {
  const town = townWithNeighbor();
  const npc = town.people[1];
  const x0 = npc.x;
  const y0 = npc.y;
  playerPresentCoin(town);
  assert.ok(town.exchange.offers.length === 1);
  const ticks = Math.ceil(COIN.decideMs / DT) + 1;
  for (let i = 0; i < ticks; i += 1) {
    stepTown(town, NONE, DT);
    assert.equal(npc.x, x0);
    assert.equal(npc.y, y0);
  }
  const fight = beginPlayerFight(town);
  assert.ok(fight);
  assert.equal(fight.opponent, npc);
  assert.deepEqual(fight.setup.fighters[0].stats, town.player.stats);
  assert.deepEqual(fight.setup.fighters[1].stats, npc.stats);
  assert.equal(fight.setup.npcStyle, npc.style);
  assert.deepEqual(fight.setup.looks, [0, npc.look]);
  assert.equal(beginPlayerFight(town), null);
});

test('endPlayerFight: winner 0 でプレイヤー +1・NPC −1、1 で逆、null で増減なし。二人の HP が結果の値になる（スタミナは書き戻さない）', () => {
  const cases = [
    [0, 1, -1],
    [1, -1, 1],
    [null, 0, 0],
  ];
  for (const [winner, playerDelta, npcDelta] of cases) {
    const { town, npc, fight } = townInFight();
    const xs = fight.setup.stage.startXs;
    endPlayerFight(town, {
      winner,
      reason: 'ko',
      fighters: [
        { hp: 1, stamina: 2, x: xs[0] },
        { hp: 3, stamina: 4, x: xs[1] },
      ],
    });
    assert.equal(town.player.coins, COIN.startCoins + playerDelta, `winner ${winner}`);
    assert.equal(npc.coins, COIN.startCoins + npcDelta, `winner ${winner}`);
    assert.deepEqual([town.player.hp, npc.hp], [1, 3]);
    assert.equal('stamina' in town.player, false, 'スタミナを書き戻している');
    assert.equal('stamina' in npc, false, 'スタミナを書き戻している');
    assert.equal(town.exchange.offers.length, 0);
  }
});

test('createTown: NPC が10人で名前の頭文字が ID 順に A〜J、プレイヤーの名前は YOU', () => {
  const town = createTown({ seed: 21 });
  const npcs = town.people.slice(1);
  assert.equal(npcs.length, NPC.count);
  assert.equal(NPC.count, 10);
  assert.deepEqual(npcs.map((p) => p.id), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(npcs.map((p) => p.name[0]), 'ABCDEFGHIJ'.split(''));
  assert.deepEqual(npcs.map((p) => p.name), NPC_NAMES.slice(0, NPC.count));
  assert.equal(town.player.name, PLAYER_NAME);
  assert.equal(PLAYER_NAME, 'YOU');
});

test('createTown: 始めたときの順位は ACE〜JOE の順でプレイヤーが最下位', () => {
  const town = createTown({ seed: 21 });
  for (let id = 1; id <= NPC.count; id++) assert.equal(rankOf(town.ranking, id), id);
  assert.equal(rankOf(town.ranking, town.player.id), NPC.count + 1);
});

test('createTown: NPC の頭のよさは ID 順に下がり JOE が 0.2・0〜1、ステータスはプレイヤーと同じ', () => {
  const town = createTown({ seed: 21 });
  const npcs = town.people.slice(1);
  for (let i = 1; i < npcs.length; i++) assert.ok(npcs[i - 1].style.smarts > npcs[i].style.smarts);
  for (const p of npcs) assert.ok(p.style.smarts >= 0 && p.style.smarts <= 1);
  assert.equal(npcs[npcs.length - 1].style.smarts, 0.2);
  assert.deepEqual(npcs.map((p) => p.style.smarts), NPC_SMARTS.slice(0, NPC.count));
  for (const p of npcs) assert.deepEqual(p.stats, playerStats());
});

test('createTown: town.ranking の最初の順位はプレイヤーが最下位で、全員が入っている', () => {
  const town = createTown({ seed: 22 });
  assert.equal(rankCount(town.ranking), NPC.count + 1);
  assert.equal(rankOf(town.ranking, town.player.id), NPC.count + 1);
  for (const p of town.people) assert.deepEqual(town.ranking.records[p.id], { wins: 0, losses: 0 });
});

test('endPlayerFight: 順位と勝ち数・負け数が動く（プレイヤーが勝てば相手の順位に上がり、引き分けは動かない）', () => {
  const { town, npc, fight } = townInFight();
  const npcRank = rankOf(town.ranking, npc.id);
  endPlayerFight(town, { winner: 0, reason: 'ko', fighters: endFighters(fight, [5, 5]) });
  assert.equal(rankOf(town.ranking, town.player.id), npcRank);
  assert.deepEqual(town.ranking.records[town.player.id], { wins: 1, losses: 0 });
  assert.deepEqual(town.ranking.records[npc.id], { wins: 0, losses: 1 });
  const draw = townInFight();
  const before = draw.town.ranking.order.slice();
  endPlayerFight(draw.town, { winner: null, reason: 'time', fighters: endFighters(draw.fight, [5, 5]) });
  assert.deepEqual(draw.town.ranking.order, before);
  assert.deepEqual(draw.town.ranking.records[draw.town.player.id], { wins: 0, losses: 0 });
});

/**
 * 戦闘の材料を取り出した街（NPC 4人）を作り、相手でない NPC の1人を knockOut、残りの2人に approach のオファーを作る。
 * @param {number} seed 街の種
 * @returns {{ town: object, away: object, fight: object }} 街・いない状態にした NPC・戦闘の材料
 */
function fightTownWithOthers(seed) {
  const { town, npc, fight } = townInFight(seed, 4);
  assert.ok(fight, '戦闘の材料が取り出せる');
  const others = town.people.slice(1).filter((p) => p !== npc);
  assert.equal(others.length, 3);
  knockOut(town, others[0]);
  startApproach(town.exchange, others[1], others[2], { autoAnswer: true });
  town.exchange.cooldowns.push({ aId: others[1].id, bId: others[2].id, leftMs: 5000 });
  return { town, away: others[0], fight };
}

/**
 * 時刻以外の街の状態の写し（人ごとの位置・HP・コイン・away・wander・errand、オファー、見せない時間、ファイト、順位）。
 * @param {object} town 街の状態
 * @returns {object} 写し（比べる用）
 */
function frozenState(town) {
  return structuredClone({
    people: town.people.map((p) => ({
      x: p.x, y: p.y, hp: p.hp, coins: p.coins, away: p.away, wander: p.wander, errand: p.errand,
    })),
    offers: town.exchange.offers.map((o) => ({ ...o, from: o.from.id, to: o.to.id })),
    cooldowns: town.exchange.cooldowns,
    streetFights: town.streetFights.length,
    order: [...town.ranking.order],
    records: town.ranking.records,
  });
}

test('advanceTownClockInFight: 戦闘の間は時刻だけが dt の合計だけ進み、街のほかの状態も乱数も変わらない。戻る時刻を過ぎたいない人は街に戻った後の最初の stepTown で戻る', () => {
  const a = fightTownWithOthers(5);
  const b = fightTownWithOthers(5);
  const before = frozenState(a.town);
  const startMs = a.town.clock.ms;
  const returnAt = a.away.away.returnAt;
  let total = 0;
  const dts = [DT, 1000, 7777, hoursToMs(LIVING.knockoutHours)];
  for (const dt of dts) {
    advanceTownClockInFight(a.town, dt);
    total += dt;
    assert.ok(Math.abs(a.town.clock.ms - (startMs + total)) < 1e-6, `時刻は dt の合計だけ進む（${a.town.clock.ms} と ${startMs + total}）`);
  }
  assert.ok(a.town.clock.ms > returnAt, '戻る時刻を過ぎるまで進めた');
  assert.deepEqual(frozenState(a.town), before);
  assert.equal(isAway(a.away), true, '戦闘の間はいないまま');
  assert.equal(a.town.rng.next(), b.town.rng.next(), '乱数を引かない');
  assert.equal(b.town.clock.ms, startMs, '呼んでいない街の時刻は進まない');

  endPlayerFight(a.town, { winner: null, reason: 'time', fighters: endFighters(a.fight, [5, 5]) });
  stepTown(a.town, NONE, DT);
  assert.equal(isAway(a.away), false, '戻った後の最初の stepTown で戻る');
});

test('advanceTownClockInFight: 戦闘の外（playerStage が null）で呼ぶと Error', () => {
  const town = townWithNeighbor();
  assert.equal(town.playerStage, null);
  assert.throws(() => advanceTownClockInFight(town, DT), /playerStage/);
});

test('街で NPC が見せてくる流れ: 同じ種なら毎ティックのオファーと位置が同じで、少なくとも1回オファーができ、断った NPC はしばらく見せてこない', () => {
  const make = () => {
    const town = createTown({ seed: 22, npcCount: 4, map: openMap(), territoryRects: wholeMapRects() });
    town.people.slice(1).forEach((p, i) => {
      p.x = town.player.x + 10 + i * 6;
      p.y = town.player.y;
    });
    return town;
  };
  const a = make();
  const b = make();
  let made = false;
  const ticks = Math.round((120 * 1000) / DT);
  for (let t = 0; t < ticks; t += 1) {
    stepTown(a, NONE, DT);
    stepTown(b, NONE, DT);
    assert.deepEqual(offerList(a), offerList(b), `tick ${t}`);
    assert.deepEqual(positions(a), positions(b), `tick ${t}`);
    if (a.exchange.offers.length > 0) made = true;
  }
  assert.ok(made, 'オファーができない');

  const town = make();
  let challenger = null;
  for (let t = 0; t < ticks && challenger === null; t += 1) {
    stepTown(town, NONE, DT);
    const offer = askedBy(town.exchange, town.player);
    if (offer) challenger = offer.from;
  }
  assert.ok(challenger, '見せてこない');
  playerRefuseCoin(town);
  const until = Math.floor((COIN.refuseCooldownMs - 500) / DT);
  for (let t = 0; t < until; t += 1) {
    stepTown(town, NONE, DT);
    for (const o of town.exchange.offers) {
      if (o.phase === 'declined') continue; // 断った印の間のオファーは残る
      assert.ok(!(o.from === challenger && o.to === town.player), `tick ${t}`);
    }
  }
});

/**
 * 断られた覚えの確かめ用に、開けた地図に NPC を npcCount 人作り、プレイヤーの近くに置く（二人目からは6ドットずつ右）。
 * 乱数の next は常に 0（確率の判断が必ず当たる）にし、NPC 同士は長いしばらく見せない時間を付けて見せ合わないようにする
 * （プレイヤーへの見せてくる判断だけを確かめるため）。
 * @param {number} npcCount NPC の数
 * @returns {{ town: object, spots: Array<{x: number, y: number}> }} 街と、NPC ごとの待ち位置（town.people[i + 1] の位置）
 */
function refusalTown(npcCount) {
  const town = createTown({ seed: 5, npcCount, map: openMap(), territoryRects: wholeMapRects() });
  town.rng.next = () => 0;
  const npcs = town.people.slice(1);
  const spots = npcs.map((_, i) => ({ x: town.player.x + 10 + i * 6, y: town.player.y }));
  npcs.forEach((p, i) => {
    p.x = spots[i].x;
    p.y = spots[i].y;
  });
  for (let i = 0; i < npcs.length; i += 1) {
    for (let j = i + 1; j < npcs.length; j += 1) {
      town.exchange.cooldowns.push({ aId: npcs[i].id, bId: npcs[j].id, leftMs: 1e9 });
    }
  }
  return { town, spots };
}

/**
 * 街を ms ミリ秒（ティックの切り上げ）進める。やり取りの途中でない NPC は毎ティックの前に待ち位置へ置き直す（プレイヤーの近くに居続けさせる）。
 * @param {object} town 街の状態
 * @param {Array<{x: number, y: number}>} spots NPC ごとの待ち位置
 * @param {number} ms 進める時間（ミリ秒）
 * @param {function(number): void} [onTick] 各ティックの後に呼ぶ（引数はティックの番号）
 * @returns {void}
 */
function tickHeld(town, spots, ms, onTick = () => {}) {
  const ticks = Math.ceil(ms / DT);
  for (let t = 0; t < ticks; t += 1) {
    town.people.slice(1).forEach((p, i) => {
      if (!isEngaged(town.exchange, p) && approachingTo(town.exchange, p) === null) {
        p.x = spots[i].x;
        p.y = spots[i].y;
      }
    });
    stepTown(town, NONE, DT);
    onTick(t);
  }
}

test('断った NPC は、V でも答えずの時間切れでも、同じ日のうちはプレイヤーに見せてこず、断られていない NPC は見せてくる', () => {
  for (const mode of ['refuse', 'timeout']) {
    const { town, spots } = refusalTown(2);
    const ex = town.exchange;
    let challenger = null;
    const ticks = Math.ceil(10000 / DT);
    for (let t = 0; t < ticks && challenger === null; t += 1) {
      tickHeld(town, spots, DT);
      const offer = askedBy(ex, town.player);
      if (offer) challenger = offer.from;
    }
    assert.ok(challenger, `NPC が見せてこない（${mode}）`);
    const other = town.people.slice(1).find((p) => p !== challenger);
    const day = dayOf(town.clock);
    if (mode === 'refuse') playerRefuseCoin(town);
    else tickHeld(town, spots, COIN.answerMs + 500);
    assert.deepEqual(ex.refusals.filter((r) => r.fromId === challenger.id), [{ fromId: challenger.id, toId: town.player.id, day }], mode);

    let otherOffered = false;
    tickHeld(town, spots, COIN.refuseCooldownMs + 5000, () => {
      for (const o of ex.offers) {
        if (o.phase === OFFER_PHASES.declined || o.to !== town.player) continue;
        assert.notEqual(o.from, challenger, `断った NPC が見せてきた（${mode}）`);
        if (o.from === other) otherOffered = true;
      }
    });
    assert.equal(dayOf(town.clock), day, '日付が変わっていない');
    assert.ok(otherOffered, `断られていない NPC が見せてこない（${mode}）`);
  }
});

test('断られた翌日（日付が変わった後）は、断った NPC がまたプレイヤーに見せてくる', () => {
  for (const mode of ['refuse', 'timeout']) {
    const { town, spots } = refusalTown(1);
    const ex = town.exchange;
    const npc = town.people[1];
    for (let t = 0; t < Math.ceil(10000 / DT) && askedBy(ex, town.player) === null; t += 1) tickHeld(town, spots, DT);
    assert.ok(askedBy(ex, town.player), `NPC が見せてこない（${mode}）`);
    const day = dayOf(town.clock);
    if (mode === 'refuse') playerRefuseCoin(town);
    else tickHeld(town, spots, COIN.answerMs + 500);
    assert.deepEqual(ex.refusals, [{ fromId: npc.id, toId: town.player.id, day }], `断った覚えが付いた（${mode}）`);
    tickHeld(town, spots, COIN.refuseCooldownMs + 1000, () => {
      assert.ok(!ex.offers.some((o) => o.from === npc && o.to === town.player && o.phase !== OFFER_PHASES.declined), mode);
    });
    assert.equal(dayOf(town.clock), day);

    fastForwardTown(town, (day + 1) * CLOCK.dayMs - town.clock.ms + 100);
    assert.equal(dayOf(town.clock), day + 1, '日付が1つ進んだ');
    assert.deepEqual(ex.refusals.map((r) => r.day), [day], '覚えは前の日のまま');
    let offered = ex.offers.some((o) => o.from === npc && o.to === town.player && o.phase !== OFFER_PHASES.declined);
    tickHeld(town, spots, 3000, () => {
      if (ex.offers.some((o) => o.from === npc && o.to === town.player && o.phase !== OFFER_PHASES.declined)) offered = true;
    });
    assert.ok(offered, `日付が変わっても NPC が見せてこない（${mode}）`);
  }
});

/**
 * 時間帯の始まりの時刻（0日目）から、さらに hours 時間たった時刻の ms を返す。
 * @param {string} period PERIODS の値
 * @param {number} hours 始まりからの時間（ゲーム内の時間）
 * @returns {number} 時刻（ms）
 */
function msInPeriod(period, hours) {
  return hoursToMs(CLOCK.periodStartHours[period] + hours);
}

/**
 * HP を ratio の分だけ回復したあとの値（最大値で止まる）を返す（期待値を求める用）。
 * @param {{ hp: number, stats: { maxHp: number } }} person 人（回復前の HP を持つ）
 * @param {number} ratio 最大 HP に対する回復の割合
 * @returns {number} 回復後の HP
 */
function healedHp(person, ratio) {
  return Math.min(person.stats.maxHp, person.hp + Math.round(person.stats.maxHp * ratio));
}

/**
 * 人を建物の入口の点に立たせる。
 * @param {object} town 街の状態
 * @param {object} person 人
 * @param {string} place 建物（'diner' か 'motel'）
 * @returns {void}
 */
function standAtEntrance(town, person, place) {
  person.x = town.map.entrances[place].x;
  person.y = town.map.entrances[place].y;
}

/**
 * プレイヤーを暗転させて、他の人とのコインのやり取りから切り離す（NPC の予定の確認で、プレイヤーとのやり取りが混ざらないようにする）。
 * @param {object} town 街の状態
 * @returns {void}
 */
function sidelinePlayer(town) {
  knockOut(town, town.player);
}

test('createTown: 時刻は CLOCK.startHour で朝。stepTown が時刻を dt だけ進める', () => {
  const town = createTown({ seed: 1, npcCount: 2 });
  assert.equal(clockReading(town.clock).hour, CLOCK.startHour);
  assert.equal(periodOf(town.clock), PERIODS.morning);
  const before = town.clock.ms;
  stepTown(town, NONE, DT);
  assert.equal(town.clock.ms, before + DT);
  for (const p of town.people) {
    assert.equal(p.away, null);
    assert.equal(p.lastAteStamp, null);
  }
  assert.equal(town.people[1].errand, null);
});

test('endPlayerFight: HP が0の側（プレイヤー・相手・両方）だけがいない状態（knockout）になり、0にならずに負けた側はならない', () => {
  const cases = [
    { hps: [0, 5], away: [true, false] },
    { hps: [5, 0], away: [false, true] },
    { hps: [0, 0], away: [true, true] },
    { hps: [1, 1], away: [false, false] },
  ];
  for (const { hps, away } of cases) {
    const { town, npc, fight } = townInFight();
    endPlayerFight(town, {
      winner: hps[0] === 0 ? 1 : 0,
      fighters: endFighters(fight, hps),
    });
    assert.deepEqual([isAway(town.player), isAway(npc)], away, `hps ${hps}`);
    const people = [town.player, npc];
    people.forEach((p, i) => {
      if (away[i]) {
        assert.equal(p.away.reason, AWAY_REASONS.knockout);
        assert.equal(p.away.returnAt, town.clock.ms + hoursToMs(LIVING.knockoutHours));
      }
    });
  }
});

test('書き戻した HP は stepTown で回復しない', () => {
  const { town, npc, fight } = townInFight();
  endPlayerFight(town, {
    winner: 0,
    fighters: endFighters(fight, [3, 4]),
  });
  for (let i = 0; i < 10; i += 1) stepTown(town, NONE, DT);
  assert.deepEqual([town.player.hp, npc.hp], [3, 4]);
});

test('beginPlayerFight: setup.stage が town.playerStage と同じで、街の位置は動かない。endPlayerFight で二人の街の位置が戦闘の終わりの位置になり playerStage が null に戻る', () => {
  const town = townWithNeighbor();
  const npc = town.people[1];
  playerPresentCoin(town);
  const ticks = Math.ceil(COIN.decideMs / DT) + 1;
  for (let i = 0; i < ticks; i += 1) stepTown(town, NONE, DT);
  assert.equal(town.playerStage, null);
  const before = positions(town);
  const fight = beginPlayerFight(town);
  assert.equal(fight.setup.stage, town.playerStage);
  assert.deepEqual(positions(town), before);
  const stage = fight.setup.stage;
  const fighters = movedFighters(fight, [5, 5]);
  const expected = fighters.map((f) => stageToTown(stage, f.x));
  assert.notDeepEqual(expected.map((e) => e.x), before.slice(0, 2).map((p) => p[0]));
  endPlayerFight(town, { winner: 0, fighters });
  assert.equal(town.playerStage, null);
  assert.deepEqual([town.player.x, town.player.y], [expected[0].x, expected[0].y]);
  assert.deepEqual([npc.x, npc.y], [expected[1].x, expected[1].y]);
});

test('endPlayerFight: beginPlayerFight を通っていない（playerStage が null）と Error', () => {
  const { town, fight } = townInFight();
  town.playerStage = null;
  assert.throws(() => endPlayerFight(town, { winner: 0, fighters: endFighters(fight, [5, 5]) }), /playerStage/);
});

test('endPlayerFight: HP 0 の暗転で、いなくなった位置（away.x・away.y）が書き戻した位置になる', () => {
  const { town, fight } = townInFight();
  const stage = fight.setup.stage;
  const fighters = movedFighters(fight, [0, 5]);
  const expected = stageToTown(stage, fighters[0].x);
  assert.notEqual(expected.x, town.player.x);
  endPlayerFight(town, { winner: 1, fighters });
  assert.equal(isAway(town.player), true);
  assert.deepEqual([town.player.away.x, town.player.away.y], [expected.x, expected.y]);
});

/**
 * いない人が戻る前に街を進められるティック数（戻る時刻の1ティック手前まで）。
 * @param {object} town 街の状態
 * @param {object} person いない人
 * @returns {number} ティック数
 */
function ticksBeforeReturn(town, person) {
  return Math.floor(msUntilReturn(town, person) / DT) - 1;
}

test('いない NPC はコインを見せる相手にならず見せてもこない。いない人は動かない', () => {
  // 見せてこられる条件（HP 満タン・組に冷却時間なし）のままの NPC を knockOut だけでいなくする。
  const town = townWithNeighbor();
  const npc = town.people[1];
  const control = townWithNeighbor();
  const controlNpc = control.people[1];
  knockOut(town, npc);
  assert.ok(isAway(npc));
  assert.equal(town.exchange.cooldowns.length, 0);
  town.player.x = npc.x - COIN.showRangeDots / 4;
  town.player.y = npc.y;
  playerPresentCoin(town);
  assert.equal(town.exchange.offers.length, 0);
  playerAct(town);
  assert.equal(town.exchange.offers.length, 0);
  const x = npc.x;
  const y = npc.y;
  const ticks = ticksBeforeReturn(town, npc);
  assert.ok(ticks > 0);
  let controlOffered = false;
  for (let i = 0; i < ticks; i += 1) {
    stepTown(town, NONE, DT);
    assert.equal(town.exchange.offers.length, 0, `tick ${i}`);
    if (!controlOffered) {
      stepTown(control, NONE, DT);
      controlOffered = control.exchange.offers.some((o) => o.from === controlNpc);
    }
  }
  assert.ok(controlOffered, 'knockOut しなければ見せてくるはず（テストが分岐を見ていない）');
  assert.deepEqual([npc.x, npc.y], [x, y]);
});

test('いないプレイヤーには NPC が見せてこず、プレイヤーの操作は何もせず、動かない', () => {
  const town = townWithNeighbor();
  const npc = town.people[1];
  npc.facing = 'left';
  knockOut(town, town.player);
  const x = town.player.x;
  const y = town.player.y;
  playerPresentCoin(town);
  playerAct(town);
  playerRefuseCoin(town);
  assert.equal(town.exchange.offers.length, 0);
  const ticks = ticksBeforeReturn(town, town.player);
  assert.ok(ticks > 0);
  for (let i = 0; i < ticks; i += 1) {
    stepTown(town, { x: 1, y: 0 }, DT);
    assert.equal(town.exchange.offers.length, 0, `tick ${i}`);
  }
  assert.deepEqual([town.player.x, town.player.y], [x, y]);
});

test('playerAct: 朝・昼・夜のダイナーの入口で食べる（eat）。この時間帯にもう食べた入口・入口でない所ではコインを見せる。モーテルの入口ではどの時間帯でも寝る', () => {
  for (const period of Object.values(PERIODS)) {
    const eat = createTown({ seed: 2, npcCount: 0 });
    eat.clock.ms = msInPeriod(period, 1);
    standAtEntrance(eat, eat.player, 'diner');
    playerAct(eat);
    assert.equal(eat.player.away.reason, AWAY_REASONS.eat, period);
    assert.equal(eat.player.away.returnAt, eat.clock.ms + hoursToMs(LIVING.eatHours), period);

    const sleep = createTown({ seed: 2, npcCount: 0 });
    sleep.clock.ms = msInPeriod(period, 1);
    standAtEntrance(sleep, sleep.player, 'motel');
    playerAct(sleep);
    assert.equal(sleep.player.away.reason, AWAY_REASONS.sleep, period);
    assert.equal(sleep.player.away.returnAt, sleep.clock.ms + hoursToMs(LIVING.sleepHours), period);
  }

  /**
   * プレイヤーを place の入口（null なら出発点）に立たせ、その右隣に NPC を置いた街を作る。
   * @param {(string|null)} place 建物
   * @param {number} ms 時刻
   * @returns {object} 街の状態
   */
  const withNeighbor = (place, ms) => {
    const t = createTown({ seed: 2, npcCount: 1 });
    t.clock.ms = ms;
    if (place) standAtEntrance(t, t.player, place);
    const n = t.people[1];
    n.x = t.player.x + COIN.showRangeDots / 4;
    n.y = t.player.y;
    n.facing = 'left';
    t.player.facing = 'right';
    assert.ok(canStand(t.map, n.x, n.y), '隣の NPC を立てる所に置けない');
    return t;
  };
  const ate = withNeighbor('diner', msInPeriod(PERIODS.morning, 1));
  ate.player.lastAteStamp = periodStamp(ate.clock);
  playerAct(ate);
  assert.equal(isAway(ate.player), false);
  assert.equal(ate.exchange.offers.length, 1);

  const elsewhere = withNeighbor(null, msInPeriod(PERIODS.noon, 1));
  playerAct(elsewhere);
  assert.equal(isAway(elsewhere.player), false);
  assert.equal(elsewhere.exchange.offers.length, 1);

  const asked = withNeighbor('diner', msInPeriod(PERIODS.noon, 1));
  showCoin(asked.exchange, asked.people, asked.people[1], { autoAnswer: false });
  const offer = askedBy(asked.exchange, asked.player);
  assert.ok(offer, '見せられていない');
  playerAct(asked);
  assert.equal(isAway(asked.player), false);
  assert.equal(offer.phase, OFFER_PHASES.accepted);
});

test('NPC の一日の予定: HP が足りない NPC は朝からでも夜からでもモーテルに向かって寝て、寝始めの sleepHours 時間後ちょうどに戻り、戻ったティックに入口の近くにいて HP が回復している', () => {
  for (const period of [PERIODS.morning, PERIODS.night]) {
    const town = createTown({ seed: 31, npcCount: 6 });
    sidelinePlayer(town);
    const npcs = town.people.slice(1);
    for (const n of npcs) n.hp = 1;
    const expected = npcs.map((n) => healedHp(n, LIVING.sleepHealRatio));
    town.clock.ms = msInPeriod(period, 0);
    const motel = town.map.entrances.motel;
    const reach = NPC.walkSpeed * (DT / 1000) * 2;
    const sleptAt = npcs.map(() => null);
    const returned = npcs.map(() => false);
    const cap = Math.ceil(((LIVING.errandMaxMs + hoursToMs(LIVING.sleepHours)) * 1.2) / DT);
    for (let t = 0; t < cap && returned.includes(false); t += 1) {
      stepTown(town, NONE, DT);
      npcs.forEach((n, i) => {
        if (sleptAt[i] === null) {
          if (isAway(n) && n.away.reason === AWAY_REASONS.sleep) {
            sleptAt[i] = town.clock.ms;
            // 時刻の足し算の浮動小数点の誤差だけを許す。
            assert.ok(Math.abs(n.away.returnAt - sleptAt[i] - hoursToMs(LIVING.sleepHours)) < 1e-6, `NPC ${n.id}`);
          }
        } else if (!returned[i] && !isAway(n)) {
          returned[i] = true;
          assert.ok(Math.hypot(n.x - motel.x, n.y - motel.y) <= reach, `NPC ${n.id} が入口にいない（${period}）`);
          assert.equal(n.hp, expected[i], `NPC ${n.id}`);
        }
      });
      for (const p of town.people) assert.ok(canStand(town.map, p.x, p.y));
    }
    assert.ok(sleptAt.every((v) => v !== null), `寝ていない NPC がいる（${period}）`);
    assert.ok(returned.every(Boolean), `戻っていない NPC がいる（${period}）`);
  }
});

test('NPC の一日の予定: HP が間の値の NPC は朝もダイナーに向かい、食べて eatHours いなくなり、戻ったとき HP が回復している', () => {
  const town = createTown({ seed: 41, npcCount: 1 });
  sidelinePlayer(town);
  const npc = town.people[1];
  npc.hp = Math.floor((npc.stats.maxHp * (LIVING.npcSleepHpRatio + LIVING.npcHungryHpRatio)) / 2);
  town.clock.ms = msInPeriod(PERIODS.morning, 1);
  const expected = healedHp(npc, LIVING.eatHealRatio);
  const cap = Math.ceil((LIVING.errandMaxMs + hoursToMs(LIVING.eatHours) * 2) / DT);
  let ateAt = null;
  let t = 0;
  for (; t < cap && ateAt === null; t += 1) {
    stepTown(town, NONE, DT);
    if (isAway(npc)) ateAt = town.clock.ms;
  }
  assert.ok(ateAt !== null, '食べに行っていない');
  assert.equal(npc.away.reason, AWAY_REASONS.eat);
  assert.ok(Math.abs(npc.away.returnAt - (ateAt + hoursToMs(LIVING.eatHours))) <= DT);
  while (isAway(npc) && t < cap) {
    stepTown(town, NONE, DT);
    t += 1;
  }
  assert.equal(isAway(npc), false);
  assert.equal(npc.hp, expected);
});

/**
 * 本番の地図の街（NPC 2人）で、縄張り持ち ACE（縄張り 0）の近くの「縄張りの中の点」と「縄張りの外の点」の組を探す。
 * 外の点は ACE の縄張りの外の立てる点（town.candidates）で、中の点との距離が見せに行く距離の半分（COIN.noticeDots / 2）以内。
 * @param {object} town 街の状態
 * @returns {{ inside: {x: number, y: number}, outside: {x: number, y: number} }} 組
 */
function insideAndOutsideNear(town) {
  const territory = town.territories[0];
  for (const out of town.candidates) {
    if (isInTerritory(town.map, territory, out)) continue;
    for (const inn of territory.spots) {
      const d = Math.hypot(out.x - inn.x, out.y - inn.y);
      if (d > 0 && d <= COIN.noticeDots / 2) return { inside: inn, outside: out };
    }
  }
  throw new Error('縄張りの境の近くの組が見つからない');
}

/**
 * 縄張りの中の別の立てる点のうち、基準の点から見せに行く距離の半分以内の点を返す。
 * @param {object} town 街の状態
 * @param {{x: number, y: number}} base 基準の点
 * @returns {{x: number, y: number}} 縄張り 0 の中の別の点
 */
function otherSpotNear(town, base) {
  const found = town.territories[0].spots.find((s) => {
    const d = Math.hypot(s.x - base.x, s.y - base.y);
    return d > 0 && d <= COIN.noticeDots / 2;
  });
  if (!found) throw new Error('近くの別の点が無い');
  return found;
}

/**
 * 本番の地図で、縄張り持ち ACE を縄張りの中に・相手（BRUNO）を指定の点に置いた街を作る。乱数の next を常に 0（確率の判断が必ず当たる）にし、
 * プレイヤーは遠くに置く。
 * @param {{x: number, y: number}} acePoint ACE を置く点
 * @param {{x: number, y: number}} otherPoint 相手を置く点
 * @returns {{ town: object, ace: object, other: object }} 街・ACE・相手（BRUNO）
 */
function territoryTown(acePoint, otherPoint) {
  const town = createTown({ seed: 3, npcCount: 2 });
  town.rng.next = () => 0;
  const [, ace, other] = town.people;
  ace.x = acePoint.x;
  ace.y = acePoint.y;
  other.x = otherPoint.x;
  other.y = otherPoint.y;
  town.player.x = 16 * 3;
  town.player.y = 16 * 4;
  return { town, ace, other };
}

/**
 * ACE から出たオファー（見せに行く近づき）を探す。
 * @param {object} town 街の状態
 * @param {object} ace ACE
 * @returns {object|undefined} オファー
 */
function offerFrom(town, ace) {
  return town.exchange.offers.find((o) => o.from === ace);
}

test('縄張り持ちは縄張りの外の相手（NPC・プレイヤー）に見せに行かず、縄張りの中の相手には見せに行く', () => {
  const probe = createTown({ seed: 3, npcCount: 2 });
  const { inside, outside } = insideAndOutsideNear(probe);

  // 縄張りの外の NPC：確率が必ず当たる乱数でも近づきが始まらない
  const outNpc = territoryTown(inside, outside);
  for (let t = 0; t < 5; t += 1) stepTown(outNpc.town, NONE, DT);
  assert.equal(offerFrom(outNpc.town, outNpc.ace), undefined);

  // 縄張りの外のプレイヤー
  const outPlayer = territoryTown(inside, outside);
  outPlayer.town.player.x = outside.x;
  outPlayer.town.player.y = outside.y;
  outPlayer.other.x = 16 * 60;
  outPlayer.other.y = 16 * 40;
  for (let t = 0; t < 5; t += 1) stepTown(outPlayer.town, NONE, DT);
  assert.equal(offerFrom(outPlayer.town, outPlayer.ace), undefined);

  // 縄張りの中の NPC：近づきが始まる
  const inNpc = territoryTown(inside, otherSpotNear(probe, inside));
  stepTown(inNpc.town, NONE, DT);
  const offer = offerFrom(inNpc.town, inNpc.ace);
  assert.ok(offer, '縄張りの中の相手に見せに行かない');
  assert.equal(offer.to, inNpc.other);

  // 縄張りの中のプレイヤー
  const inPlayer = territoryTown(inside, otherSpotNear(probe, inside));
  inPlayer.town.player.x = inPlayer.other.x;
  inPlayer.town.player.y = inPlayer.other.y;
  inPlayer.other.x = 16 * 60;
  inPlayer.other.y = 16 * 40;
  stepTown(inPlayer.town, NONE, DT);
  const toPlayer = offerFrom(inPlayer.town, inPlayer.ace);
  assert.ok(toPlayer, '縄張りの中のプレイヤーに見せに行かない');
  assert.equal(toPlayer.to, inPlayer.town.player);
});

/**
 * 縄張り持ちが「縄張りの外にいてよい理由」を持っているか。入口へ向かう（errand）・縄張りへ戻る途中か待ち（homing）・
 * やり取りかファイトの途中（isEngaged）・見せに近づいている途中（approachingTo が null でない）のどれかなら真。
 * @param {object} town 街の状態
 * @param {object} npc 縄張り持ちの NPC
 * @returns {boolean} 理由があれば真
 */
function hasReasonOutside(town, npc) {
  return Boolean(npc.errand)
    || Boolean(npc.homing)
    || isEngaged(town.exchange, npc)
    || approachingTo(town.exchange, npc) !== null;
}

test('通しの確かめ: 縄張り持ちは縄張りの外にいるとき、そのティックか1つ前のティックに外にいる理由があるか、行き先の手前で数ドット（arriveDots 以内）越えた1ティックだけであり、うろつきの行き先は新しく入るたびに縄張りの中', () => {
  const dayTicks = Math.ceil(CLOCK.dayMs / CLOCK.fastForwardStepMs);
  const ticks = dayTicks * 2;
  let outsideChecked = 0;
  for (const seed of [1, 2, 3, 4]) {
    const town = createTown({ seed });
    const keepers = town.people.slice(1).filter((p) => p.territory.keeper);
    assert.equal(keepers.length, TERRITORY.rects.length);
    /** 縄張り持ちごとの、1つ前のティックの後のうろつきの行き先（新しく入ったかを参照の違いで見る）。 */
    const prevTarget = new Map(keepers.map((k) => [k, k.wander.target]));
    /** 縄張り持ちごとの、1つ前のティックの後に外にいる理由（hasReasonOutside）があったか。 */
    const prevReason = new Map(keepers.map((k) => [k, hasReasonOutside(town, k)]));
    for (let t = 0; t < ticks; t += 1) {
      stepTown(town, NONE, CLOCK.fastForwardStepMs);
      for (const keeper of keepers) {
        const target = keeper.wander.target;
        const walkedTarget = prevTarget.get(keeper);
        if (target !== null && target !== walkedTarget) {
          assert.ok(
            isInTerritory(town.map, town.territories[keeper.territory.index], target),
            `seed ${seed} tick ${t} NPC ${keeper.id} の行き先 (${target.x}, ${target.y}) が縄張りの外`,
          );
        }
        // いない間は行き先を持ち越さない（戻った最初のティックを例外で通さない）。
        prevTarget.set(keeper, isAway(keeper) ? null : target);
        const reason = hasReasonOutside(town, keeper);
        const hadReason = prevReason.get(keeper);
        // いない間は理由を持ち越さない（戻った最初のティックを1つ前の理由で通さない）。
        prevReason.set(keeper, isAway(keeper) ? false : reason);
        const outside = !isAway(keeper) && mustReturnToTerritory(town, keeper);
        if (outside) {
          outsideChecked += 1;
          // 許すのは2つ。1つ目は1つ前のティックの理由（hadReason）：stepTown は stepRoutine を stepExchange・
          // stepStreetFights より先に回すので、やり取りやファイトがこのティックで終わると、理由が無いまま
          // （homing もまだ付かずに）外にいる1ティックが生まれる。次のティックには stepRoutine が homing を付ける。
          // 2つ目の例外は「このティックに歩いていた行き先 walkedTarget（縄張りの中）の手前で止まり切れずに越えた分」だけ。
          // 越えた大きさは最大で NPC.arriveDots（tuning.js の NPC.walkSpeed × fastForwardStepMs / 1000 ≤ 2 × NPC.arriveDots）。
          // 軸のどちらかで差が arriveDots 以内、かつその軸を行き先の値にした点が縄張りの中なら許す。
          const territory = town.territories[keeper.territory.index];
          const overshoot = walkedTarget !== null && isInTerritory(town.map, territory, walkedTarget) && (
            (Math.abs(keeper.x - walkedTarget.x) <= NPC.arriveDots
              && isInTerritory(town.map, territory, { x: walkedTarget.x, y: keeper.y }))
            || (Math.abs(keeper.y - walkedTarget.y) <= NPC.arriveDots
              && isInTerritory(town.map, territory, { x: keeper.x, y: walkedTarget.y }))
          );
          assert.ok(
            reason || hadReason || overshoot,
            `seed ${seed} tick ${t} NPC ${keeper.id} が理由なく縄張りの外 (${keeper.x}, ${keeper.y})`,
          );
        }
      }
    }
  }
  assert.ok(outsideChecked > 0, '縄張りの外にいる縄張り持ちが一度も現れず、確かめられていない');
});
