/** 責務: 暮らしのルール（js/rules/living.js）の、ダイナーで食べる・モーテルで寝る・暗転と目覚め・いなくなるときのやり取りの取り消し・戻るまでの残り時間を確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { CLOCK, COIN, LIVING } from '../js/tuning.js';
import { HOUR_MS, createClock, hoursToMs } from '../js/rules/clock.js';
import { createCoinExchange, startApproach } from '../js/rules/coinExchange.js';
import { createPerson } from '../js/rules/people.js';
import { TOWN_MAP } from '../js/rules/townMap.js';
import {
  AWAY_REASONS,
  awayHours,
  PLACES,
  PLACE_STATUS,
  equipLiving,
  isAway,
  dinerStatus,
  placeAt,
  placeStatus,
  startEating,
  startSleeping,
  usePlace,
  knockOut,
  returnDuePeople,
  msUntilReturn,
} from '../js/rules/living.js';

/**
 * 各時間帯の始まりの時（CLOCK.periodStartHours）。
 * @type {{ morning: number, noon: number, night: number }}
 */
const S = CLOCK.periodStartHours;

/**
 * 暮らしの項目を持つ人を作る。
 * @param {number} id 番号
 * @param {{ x?: number, y?: number, hp?: number, coins?: number, maxHp?: number }} [init] 初期値
 * @returns {object} 人
 */
function resident(id, { x = 100, y = 100, hp, coins = COIN.startCoins, maxHp = 100 } = {}) {
  const person = {
    ...createPerson({ id, x, y, look: 1 }),
    stats: { maxHp, power: 10 },
    hp: hp ?? maxHp,
    coins,
  };
  equipLiving(person);
  return person;
}

/**
 * 街の形（map・clock・exchange・people）を作る。
 * @param {number} hour 始まりの時
 * @param {object[]} people 人の配列
 * @returns {object} 街
 */
function townAt(hour, people) {
  return { map: TOWN_MAP, clock: createClock(hour), exchange: createCoinExchange(), people };
}

/**
 * 人をダイナーの入口の点に立たせる。
 * @param {object} person 人
 * @returns {object} 同じ人
 */
function atDiner(person) {
  person.x = TOWN_MAP.entrances.diner.x;
  person.y = TOWN_MAP.entrances.diner.y;
  return person;
}

/**
 * 人をモーテルの入口の点に立たせる。
 * @param {object} person 人
 * @returns {object} 同じ人
 */
function atMotel(person) {
  person.x = TOWN_MAP.entrances.motel.x;
  person.y = TOWN_MAP.entrances.motel.y;
  return person;
}

test('ダイナー：食べている途中は戻らず、HP は増えない', () => {
  const q = atDiner(resident(2, { hp: 40 }));
  const town = townAt(12, [q]);
  assert.equal(startEating(town, q), true);
  town.clock.ms = q.away.returnAt - 1;
  assert.deepEqual(returnDuePeople(town), []);
  assert.equal(isAway(q), true);
  assert.equal(q.hp, 40);
});

test('ダイナー：朝・昼・夜のどれも open で食べられる。placeAt は入口の点で diner、離れると null', () => {
  const p = atDiner(resident(1, { hp: 50 }));
  const hours = [S.morning + 1, S.noon + 1, S.night + 1, 24 + 2];
  for (const hour of hours) {
    assert.equal(dinerStatus(p, createClock(hour)), PLACE_STATUS.open);
    assert.deepEqual(placeStatus(townAt(hour, [p]), p), { place: PLACES.diner, status: PLACE_STATUS.open });
  }
  assert.equal(placeAt(TOWN_MAP, p), PLACES.diner);
  p.x += LIVING.entranceDots + 1;
  assert.equal(placeAt(TOWN_MAP, p), null);
  assert.equal(placeStatus(townAt(hours[0], [p]), p), null);
});

test('ダイナー：食べると1時間いなくなり、同じ時間帯は2回食べられず、戻ると入口で HP が eatHealRatio 増える', () => {
  const p = atDiner(resident(1, { hp: 50 }));
  const town = townAt(12, [p]);
  const start = town.clock.ms;
  const eatMs = HOUR_MS * LIVING.eatHours;
  assert.equal(usePlace(town, p), true);
  assert.equal(isAway(p), true);
  assert.equal(p.away.returnAt, start + eatMs);
  assert.equal(dinerStatus(p, town.clock), PLACE_STATUS.ate);
  assert.equal(startEating(town, p), false);
  assert.equal(placeStatus(town, p), null);
  p.x = 0;
  p.y = 0;
  town.clock.ms = start + eatMs;
  const back = returnDuePeople(town);
  assert.deepEqual(back, [p]);
  assert.equal(p.x, TOWN_MAP.entrances.diner.x);
  assert.equal(p.y, TOWN_MAP.entrances.diner.y);
  assert.equal(p.hp, 50 + Math.round(100 * LIVING.eatHealRatio));
  assert.equal(isAway(p), false);

  const nearFull = atDiner(resident(2, { hp: 95 }));
  const t2 = townAt(12, [nearFull]);
  startEating(t2, nearFull);
  t2.clock.ms += eatMs;
  returnDuePeople(t2);
  assert.equal(nearFull.hp, Math.min(100, 95 + Math.round(100 * LIVING.eatHealRatio)));
});

test('ダイナー：日をまたぐ夜は1つの時間帯で、翌日の朝はまた食べられる', () => {
  const p = atDiner(resident(1, { hp: 50 }));
  const town = townAt(23, [p]);
  assert.equal(startEating(town, p), true);
  assert.equal(dinerStatus(p, createClock(24 + 2)), PLACE_STATUS.ate);
  assert.equal(dinerStatus(p, createClock(24 + S.morning)), PLACE_STATUS.open);
});

test('モーテル：どの時間帯でも寝られ、sleepHours 時間後に戻り、HP が sleepHealRatio 増えて入口にいる', () => {
  const sleepMs = hoursToMs(LIVING.sleepHours);
  for (const hour of [S.morning + 1, S.noon + 1, S.night + 1, 24 + 1]) {
    const p = atMotel(resident(1, { hp: 20 }));
    const town = townAt(hour, [p]);
    const start = town.clock.ms;
    assert.deepEqual(placeStatus(town, p), { place: PLACES.motel, status: PLACE_STATUS.open });
    assert.equal(usePlace(town, p), true);
    assert.equal(p.away.returnAt, start + sleepMs);
    town.clock.ms = p.away.returnAt;
    p.x = 0;
    p.y = 0;
    returnDuePeople(town);
    assert.equal(p.hp, 20 + Math.round(100 * LIVING.sleepHealRatio));
    assert.equal(p.x, TOWN_MAP.entrances.motel.x);
    assert.equal(p.y, TOWN_MAP.entrances.motel.y);
    assert.equal(startSleeping(town, p), true);
  }

  const late = atMotel(resident(2, { hp: 90 }));
  const t2 = townAt(S.noon + 1, [late]);
  assert.equal(startSleeping(t2, late), true);
  t2.clock.ms = late.away.returnAt;
  returnDuePeople(t2);
  assert.equal(late.hp, Math.min(100, 90 + Math.round(100 * LIVING.sleepHealRatio)));
});

test('暗転：LIVING.knockoutHours 時間後ちょうどに戻り、モーテルの入口で HP 50%（スタミナの項目は作らない）。0枚なら1枚、3枚なら3枚のまま', () => {
  const broke = resident(1, { hp: 0, coins: 0 });
  const rich = resident(2, { hp: 0, coins: 3 });
  const town = townAt(12, [broke, rich]);
  const start = town.clock.ms;
  knockOut(town, broke);
  knockOut(town, rich);
  const knockoutMs = HOUR_MS * LIVING.knockoutHours;
  assert.equal(broke.away.returnAt, start + knockoutMs);
  town.clock.ms = start + knockoutMs - 1;
  assert.deepEqual(returnDuePeople(town), []);
  assert.equal(isAway(broke), true);
  assert.equal(broke.hp, 0);
  town.clock.ms = start + knockoutMs;
  assert.equal(returnDuePeople(town).length, 2);
  for (const p of [broke, rich]) {
    assert.equal(p.x, TOWN_MAP.entrances.motel.x);
    assert.equal(p.y, TOWN_MAP.entrances.motel.y);
    assert.equal(p.hp, Math.round(100 * LIVING.wakeHpRatio));
    assert.equal('stamina' in p, false);
    assert.equal(isAway(p), false);
  }
  assert.equal(broke.coins, COIN.wakeCoins);
  assert.equal(rich.coins, 3);
});

test('目覚めの1枚：0枚の人は暗転から戻ったときだけ COIN.wakeCoins 枚もらい、寝て戻る・食べて戻るでは0枚のまま。1枚の人は暗転から戻っても1枚のまま', () => {
  const sleeper = atMotel(resident(1, { hp: 20, coins: 0 }));
  const eater = atDiner(resident(2, { hp: 20, coins: 0 }));
  const knocked = resident(3, { hp: 0, coins: 0 });
  const one = resident(4, { hp: 0, coins: 1 });
  const town = townAt(12, [sleeper, eater, knocked, one]);
  assert.equal(startSleeping(town, sleeper), true);
  assert.equal(startEating(town, eater), true);
  knockOut(town, knocked);
  knockOut(town, one);

  town.clock.ms += hoursToMs(LIVING.eatHours);
  returnDuePeople(town);
  assert.equal(isAway(eater), false);
  assert.equal(eater.coins, 0);
  assert.equal(isAway(sleeper), true);

  town.clock.ms += hoursToMs(LIVING.sleepHours);
  returnDuePeople(town);
  assert.equal(isAway(sleeper), false);
  assert.equal(sleeper.coins, 0);
  assert.equal(isAway(knocked), true);

  town.clock.ms += hoursToMs(LIVING.knockoutHours);
  returnDuePeople(town);
  assert.equal(isAway(knocked), false);
  assert.equal(knocked.coins, COIN.wakeCoins);
  assert.equal(one.coins, 1);
});

test('awayHours：理由ごとに LIVING の数値を返し、知らない理由は Error。戻る時刻はその時間', () => {
  assert.equal(awayHours(AWAY_REASONS.eat), LIVING.eatHours);
  assert.equal(awayHours(AWAY_REASONS.sleep), LIVING.sleepHours);
  assert.equal(awayHours(AWAY_REASONS.knockout), LIVING.knockoutHours);
  assert.throws(() => awayHours('nap'), Error);

  const eater = atDiner(resident(1));
  const sleeper = atMotel(resident(2));
  const fallen = resident(3, { hp: 0 });
  const town = townAt(12, [eater, sleeper, fallen]);
  const start = town.clock.ms;
  startEating(town, eater);
  startSleeping(town, sleeper);
  knockOut(town, fallen);
  assert.equal(eater.away.returnAt, start + hoursToMs(awayHours(AWAY_REASONS.eat)));
  assert.equal(sleeper.away.returnAt, start + hoursToMs(awayHours(AWAY_REASONS.sleep)));
  assert.equal(fallen.away.returnAt, start + hoursToMs(awayHours(AWAY_REASONS.knockout)));
});

test('いなくなるとき：見せている・見せられているオファーが取り消され、コインが動かない', () => {
  const a = resident(1);
  const b = resident(2);
  const c = resident(3);
  const town = townAt(12, [a, b, c]);
  startApproach(town.exchange, a, b, { autoAnswer: false });
  startApproach(town.exchange, c, a, { autoAnswer: false });
  knockOut(town, a);
  assert.equal(town.exchange.offers.length, 0);
  assert.equal(a.coins, COIN.startCoins);
  assert.equal(b.coins, COIN.startCoins);
  assert.equal(c.coins, COIN.startCoins);
  assert.equal(a.moving, false);
});

test('msUntilReturn: いない人でなければ null、いれば戻る時刻までの残りで、ちょうどで 0、過ぎると負', () => {
  const p = atDiner(resident(1, { hp: 50 }));
  const town = townAt(12, [p]);
  const eatMs = HOUR_MS * LIVING.eatHours;
  assert.equal(msUntilReturn(town, p), null);
  startEating(town, p);
  assert.equal(msUntilReturn(town, p), eatMs);
  town.clock.ms += eatMs / 2;
  assert.equal(msUntilReturn(town, p), eatMs / 2);
  town.clock.ms += eatMs / 2;
  assert.equal(msUntilReturn(town, p), 0);
  town.clock.ms += 10;
  assert.equal(msUntilReturn(town, p), -10);
});
