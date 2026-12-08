/**
 * 責務: 描画なしの早回し（js/rules/fastForward.js）が、ふだんの stepTown を刻みでくり返して、ちょうどの時刻に着くこと
 * （24時間・刻みで割り切れない時間・食べる・寝る・暗転の戻る時刻・いないときは何もしない・同じ種で同じ結果）を確かめる。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { CLOCK, COIN, LIVING } from '../js/tuning.js';
import { TOWN_MAP } from '../js/rules/townMap.js';
import { canStand } from '../js/rules/walkable.js';
import { PERIODS, HOUR_MS, dayOf, hoursToMs } from '../js/rules/clock.js';
import { OFFER_PHASES, askedBy } from '../js/rules/coinExchange.js';
import { AWAY_REASONS, isAway, knockOut, msUntilReturn } from '../js/rules/living.js';
import {
  createTown,
  stepTown,
  playerAct,
  playerPresentCoin,
  playerRefuseCoin,
  beginPlayerFight,
  endPlayerFight,
} from '../js/rules/town.js';
import { fastForwardTown, fastForwardWhileAway } from '../js/rules/fastForward.js';

/**
 * 時刻の誤差の許容（ミリ秒）。刻みの足し算で出る浮動小数点の誤差だけを許す。
 * @type {number}
 */
const EPS = 1e-6;

/**
 * 歩く向きの入力なし。
 * @type {{ x: number, y: number }}
 */
const NONE = { x: 0, y: 0 };

/**
 * 時間帯の始まりから hours 時間たった時刻（0日目、ミリ秒）を返す。
 * @param {string} period PERIODS の値
 * @param {number} hours 始まりからの時間（ゲーム内の時間）
 * @returns {number} 時刻（ミリ秒）
 */
function msInPeriod(period, hours) {
  return hoursToMs(CLOCK.periodStartHours[period] + hours);
}

/**
 * 人を建物の入口の点に立たせる。
 * @param {object} town 街の状態
 * @param {object} person 人
 * @param {string} place 'diner' か 'motel'
 * @returns {void}
 */
function standAtEntrance(town, person, place) {
  person.x = town.map.entrances[place].x;
  person.y = town.map.entrances[place].y;
}

/**
 * 全員の状態（位置・HP・いない状態）を並べた配列にする（比べる用）。
 * @param {object} town 街の状態
 * @returns {object[]} 人ごとの値
 */
function snapshot(town) {
  return town.people.map((p) => ({ x: p.x, y: p.y, hp: p.hp, away: p.away }));
}

/**
 * HP を ratio の分だけ回復したあとの値（最大値で止まる）を返す（期待値を求める用）。
 * @param {{ hp: number, stats: { maxHp: number } }} person 回復前の HP を持つ人
 * @param {number} ratio 最大 HP に対する割合
 * @returns {number} 回復後の HP
 */
function healedHp(person, ratio) {
  return Math.min(person.stats.maxHp, person.hp + Math.round(person.stats.maxHp * ratio));
}

test('fastForwardTown: 24時間でちょうど dayMs 進み、NPC が動き、全員が立てる所にいて、同じ種なら同じ結果', () => {
  const a = createTown({ seed: 7 });
  const b = createTown({ seed: 7 });
  const before = snapshot(a);
  const start = a.clock.ms;
  const advanced = fastForwardTown(a, CLOCK.dayMs);
  fastForwardTown(b, CLOCK.dayMs);
  assert.ok(Math.abs(a.clock.ms - (start + CLOCK.dayMs)) < EPS);
  assert.ok(Math.abs(advanced - CLOCK.dayMs) < EPS);
  const after = snapshot(a);
  assert.ok(
    after.slice(1).some((p, i) => p.x !== before[i + 1].x || p.y !== before[i + 1].y),
    'NPC が1人も動いていない',
  );
  for (const p of a.people) assert.ok(canStand(a.map, p.x, p.y), `人 ${p.id} が立てない所にいる`);
  assert.deepEqual(snapshot(b), after);
  assert.equal(a.clock.ms, b.clock.ms);
});

test('fastForwardTown: 刻みで割り切れない時間でも、最後の刻みが短くなってちょうどの時間だけ進む。0 以下なら進まない', () => {
  const town = createTown({ seed: 3, npcCount: 2 });
  const start = town.clock.ms;
  const duration = CLOCK.fastForwardStepMs * 3 + CLOCK.fastForwardStepMs / 3;
  fastForwardTown(town, duration);
  assert.ok(Math.abs(town.clock.ms - (start + duration)) < EPS);
  const at = town.clock.ms;
  assert.equal(fastForwardTown(town, 0), 0);
  assert.equal(fastForwardTown(town, -5), 0);
  assert.equal(town.clock.ms, at);
});

test('fastForwardWhileAway: プレイヤーがいないときは何もしない', () => {
  const town = createTown({ seed: 3, npcCount: 2 });
  const at = town.clock.ms;
  const before = snapshot(town);
  assert.equal(fastForwardWhileAway(town), 0);
  assert.equal(town.clock.ms, at);
  assert.deepEqual(snapshot(town), before);
});

test('食べる: 昼のダイナーの入口で playerAct → 早回しで、ちょうど1時間進み、HP が回復して入口に立ち、いない状態でない', () => {
  for (const missing of [50, null]) {
    const town = createTown({ seed: 2, npcCount: 3 });
    town.clock.ms = msInPeriod(PERIODS.noon, 1);
    // null のときは「最大値の近く」：回復の幅より小さい分だけ減らす。
    town.player.hp = missing ?? town.player.stats.maxHp - 1;
    standAtEntrance(town, town.player, 'diner');
    const start = town.clock.ms;
    const expectedHp = healedHp(town.player, LIVING.eatHealRatio);
    playerAct(town);
    assert.equal(town.player.away.reason, AWAY_REASONS.eat);
    const advanced = fastForwardWhileAway(town);
    assert.ok(Math.abs(town.clock.ms - (start + HOUR_MS * LIVING.eatHours)) < EPS);
    assert.ok(Math.abs(advanced - HOUR_MS * LIVING.eatHours) < EPS);
    assert.equal(town.player.hp, expectedHp);
    if (missing === null) assert.equal(town.player.hp, town.player.stats.maxHp);
    assert.equal(isAway(town.player), false);
    assert.equal(town.player.x, town.map.entrances.diner.x);
    assert.equal(town.player.y, town.map.entrances.diner.y);
  }
});

test('寝る: 朝・昼・夜と翌日の夜中（1時）のモーテルの入口で playerAct → 早回しで、ちょうど sleepHours 時間進み、HP が回復して戻り、寝ている間も街が進む', () => {
  const starts = [
    msInPeriod(PERIODS.morning, 1),
    msInPeriod(PERIODS.noon, 1),
    msInPeriod(PERIODS.night, 1),
    CLOCK.dayMs + hoursToMs(1),
  ];
  const sleepMs = hoursToMs(LIVING.sleepHours);
  for (const ms of starts) {
    const town = createTown({ seed: 4, npcCount: 3 });
    town.clock.ms = ms;
    town.player.hp = 10;
    standAtEntrance(town, town.player, 'motel');
    const expectedHp = healedHp(town.player, LIVING.sleepHealRatio);
    const before = snapshot(town);
    playerAct(town);
    assert.equal(town.player.away.reason, AWAY_REASONS.sleep);
    const advanced = fastForwardWhileAway(town);
    assert.ok(Math.abs(town.clock.ms - (ms + sleepMs)) < EPS, `開始 ${ms}`);
    assert.ok(Math.abs(advanced - sleepMs) < EPS, `開始 ${ms}`);
    assert.equal(town.player.hp, expectedHp);
    assert.equal(isAway(town.player), false);
    assert.equal(town.player.x, town.map.entrances.motel.x);
    const after = snapshot(town);
    assert.ok(
      after.slice(1).some((p, i) => p.x !== before[i + 1].x || p.y !== before[i + 1].y),
      `寝ている間に NPC が1人も動いていない（開始 ${ms}）`,
    );
  }
});

test('暗転: HP が0になると、早回しでちょうど LIVING.knockoutHours 時間後にモーテルの入口で最大 HP の割合で目覚め、コインが0枚なら目覚めの1枚をもらう', () => {
  const town = createTown({ seed: 6, npcCount: 1 });
  const npc = town.people[1];
  npc.x = town.player.x + COIN.showRangeDots / 4;
  npc.y = town.player.y;
  assert.ok(canStand(town.map, npc.x, npc.y), '隣の NPC を立てる所に置けない');
  town.player.facing = 'right';
  playerPresentCoin(town);
  for (let i = 0; i < Math.ceil(COIN.decideMs / (1000 / 60)) + 1; i += 1) stepTown(town, NONE, 1000 / 60);
  const fight = beginPlayerFight(town);
  assert.ok(fight, '戦闘に入れていない');
  town.player.coins = 0;
  endPlayerFight(town, {
    winner: null,
    fighters: [
      { hp: 0, x: fight.setup.stage.startXs[0] },
      { hp: npc.hp, x: fight.setup.stage.startXs[1] },
    ],
  });
  assert.equal(town.player.away.reason, AWAY_REASONS.knockout);
  const start = town.clock.ms;
  assert.ok(msUntilReturn(town, town.player) > 0);
  fastForwardWhileAway(town);
  assert.ok(Math.abs(town.clock.ms - (start + HOUR_MS * LIVING.knockoutHours)) < EPS);
  assert.equal(isAway(town.player), false);
  assert.equal(town.player.hp, Math.round(town.player.stats.maxHp * LIVING.wakeHpRatio));
  assert.equal(town.player.x, TOWN_MAP.entrances.motel.x);
  assert.equal(town.player.y, TOWN_MAP.entrances.motel.y);
  assert.equal(town.player.coins, COIN.wakeCoins);
});

/**
 * プレイヤーを knockOut した街を fastForwardWhileAway だけで（暗転の LIVING.knockoutHours 時間）早回しして、NPC 同士のファイトの結果（順位・勝ち数と負け数）を返す。
 * @param {number} seed 乱数の種
 * @returns {{ order: number[], records: object, initialOrder: number[] }} 早回し後（プレイヤーが戻る時刻）の順位・勝ち数と負け数・最初の順位
 */
function runAwayDay(seed) {
  const town = createTown({ seed });
  const initialOrder = town.ranking.order.slice();
  knockOut(town, town.player);
  fastForwardWhileAway(town);
  return { order: town.ranking.order.slice(), records: JSON.parse(JSON.stringify(town.ranking.records)), initialOrder };
}

test('早回し: プレイヤーが暗転でいない LIVING.knockoutHours 時間の間にも NPC 同士のファイトが起きて、勝ち数・負け数が付き順位が動く。同じ種なら同じ結果', () => {
  const a = runAwayDay(8);
  const total = Object.values(a.records).reduce((sum, r) => sum + r.wins, 0);
  assert.ok(total > 0, 'NPC 同士のファイトが起きていない');
  assert.notDeepEqual(a.order, a.initialOrder);
  assert.deepEqual(runAwayDay(8), a);
});

test('寝ている間の早回しで日付をまたぐと、前の日にプレイヤーに断られた NPC が、目覚めた後にまた見せてくる', () => {
  const whole = { colMin: 0, colMax: TOWN_MAP.cols - 1, rowMin: 0, rowMax: TOWN_MAP.rows - 1 };
  const dt = 1000 / 60;
  const town = createTown({ seed: 2, npcCount: 1, territoryRects: Array.from({ length: 5 }, () => whole) });
  town.rng.next = () => 0;
  const npc = town.people[1];
  const ex = town.exchange;
  // 0日目の終わり（寝る時間の半分の手前、さらに1分の余裕）。寝ている間に日付が変わる。
  town.clock.ms = CLOCK.dayMs - hoursToMs(LIVING.sleepHours / 2) - 60000;
  standAtEntrance(town, town.player, 'motel');
  town.player.hp = 10;
  /**
   * NPC をプレイヤーの右隣（見せられる距離）に置き直す。
   * @returns {void}
   */
  const placeNpc = () => {
    npc.x = town.player.x + 10;
    npc.y = town.player.y;
    assert.ok(canStand(town.map, npc.x, npc.y), 'NPC を立てる所に置けない');
  };
  placeNpc();
  /**
   * NPC からプレイヤーへの、断った印でないオファーがあるか。
   * @returns {boolean} あれば true
   */
  const offering = () => ex.offers.some((o) => o.from === npc && o.to === town.player && o.phase !== OFFER_PHASES.declined);

  let asked = false;
  for (let t = 0; t < 600 && !asked; t += 1) {
    stepTown(town, NONE, dt);
    asked = askedBy(ex, town.player) !== null;
  }
  assert.ok(asked, 'NPC が見せてこない');
  const day = dayOf(town.clock);
  assert.equal(day, 0);
  playerRefuseCoin(town);
  assert.deepEqual(ex.refusals, [{ fromId: npc.id, toId: town.player.id, day }], '断った覚えが付いた');
  // 断った印が消えるまで進める（寝る操作が答えを待つオファーを受けてしまわないように）。
  for (let t = 0; t < Math.ceil((COIN.refuseShowMs + 500) / dt); t += 1) {
    stepTown(town, NONE, dt);
    assert.equal(offering(), false, '同じ日のうちに見せてきた');
  }
  assert.equal(askedBy(ex, town.player), null);
  standAtEntrance(town, town.player, 'motel');
  playerAct(town);
  assert.equal(town.player.away.reason, AWAY_REASONS.sleep);

  fastForwardWhileAway(town);
  assert.equal(isAway(town.player), false);
  assert.equal(dayOf(town.clock), day + 1, '寝ている間に日付が変わった');
  assert.deepEqual(ex.refusals.map((r) => r.day), [day], '覚えは前の日のまま');

  placeNpc();
  let offered = offering();
  for (let t = 0; t < Math.ceil(3000 / dt) && !offered; t += 1) {
    stepTown(town, NONE, dt);
    offered = offering();
  }
  assert.ok(offered, '日付が変わった後も NPC が見せてこない');
});
