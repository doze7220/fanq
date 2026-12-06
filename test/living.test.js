/** 責務: 暮らしのルール（js/rules/living.js）の、スタミナの回復・ダイナーで食べる・モーテルで寝る・暗転と目覚め・いなくなるときのやり取りの取り消し・戻るまでの残り時間を確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { CLOCK, COIN, LIVING } from '../js/tuning.js';
import { HOUR_MS, createClock } from '../js/rules/clock.js';
import { createCoinExchange, startApproach } from '../js/rules/coinExchange.js';
import { createPerson } from '../js/rules/people.js';
import { TOWN_MAP } from '../js/rules/townMap.js';
import {
  PLACES,
  PLACE_STATUS,
  equipLiving,
  isAway,
  regenStamina,
  dinerStatus,
  motelStatus,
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
 * 暮らしの項目を持つ人を作る。
 * @param {number} id 番号
 * @param {{ x?: number, y?: number, hp?: number, stamina?: number, coins?: number, maxHp?: number, maxStamina?: number }} [init] 初期値
 * @returns {object} 人
 */
function resident(id, { x = 100, y = 100, hp, stamina, coins = COIN.startCoins, maxHp = 100, maxStamina = 100 } = {}) {
  const person = {
    ...createPerson({ id, x, y, look: 1 }),
    stats: { maxHp, power: 10, maxStamina },
    hp: hp ?? maxHp,
    stamina: stamina ?? maxStamina,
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

test('regenStamina: 0から1分で全快し、超えず、最大値の違う人も1分で全快する。HP は増えない', () => {
  for (const maxStamina of [100, 70, 130]) {
    const p = resident(1, { stamina: 0, hp: 40, maxStamina });
    const dt = 1000 / 60;
    for (let i = 0; i < 60 * (LIVING.staminaFullMs / 1000); i += 1) regenStamina(p, dt);
    assert.ok(Math.abs(p.stamina - maxStamina) < 1e-9);
    regenStamina(p, dt * 100);
    assert.equal(p.stamina, maxStamina);
    assert.equal(p.hp, 40);
  }
  const q = atDiner(resident(2, { hp: 40 }));
  const town = townAt(12, [q]);
  assert.equal(startEating(town, q), true);
  town.clock.ms = q.away.returnAt - 1;
  assert.deepEqual(returnDuePeople(town), []);
  assert.equal(isAway(q), true);
  assert.equal(q.hp, 40);
});

test('ダイナー：朝は closed で食べられず、昼・夕・夜は open。placeAt は入口の点で diner、離れると null', () => {
  const p = atDiner(resident(1, { hp: 50 }));
  const morning = townAt(8, [p]);
  assert.equal(dinerStatus(p, morning.clock), PLACE_STATUS.closed);
  assert.equal(startEating(morning, p), false);
  assert.equal(isAway(p), false);
  for (const hour of [12, 18, 21]) {
    assert.equal(dinerStatus(p, createClock(hour)), PLACE_STATUS.open);
  }
  assert.equal(placeAt(TOWN_MAP, p), PLACES.diner);
  p.x += LIVING.entranceDots + 1;
  assert.equal(placeAt(TOWN_MAP, p), null);
  assert.equal(placeStatus(morning, p), null);
  atDiner(p);
  assert.deepEqual(placeStatus(morning, p), { place: PLACES.diner, status: PLACE_STATUS.closed });
});

test('ダイナー：食べると1時間いなくなり、同じ時間帯は2回食べられず、戻ると入口で HP が10%増える', () => {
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

test('ダイナー：日をまたぐ夜は1つの時間帯で、翌日の昼はまた食べられる', () => {
  const p = atDiner(resident(1, { hp: 50 }));
  const town = townAt(21, [p]);
  assert.equal(startEating(town, p), true);
  assert.equal(dinerStatus(p, createClock(24 + 2)), PLACE_STATUS.ate);
  assert.equal(dinerStatus(p, createClock(24 + 12)), PLACE_STATUS.open);
});

test('モーテル：夜でないと寝られず、夜は次の朝まで寝て、戻ると HP が50%増えて入口にいる', () => {
  const p = atMotel(resident(1, { hp: 20 }));
  const day = townAt(12, [p]);
  assert.equal(motelStatus(day.clock), PLACE_STATUS.closed);
  assert.equal(startSleeping(day, p), false);
  assert.equal(usePlace(day, p), false);

  const town = townAt(21, [p]);
  assert.deepEqual(placeStatus(town, p), { place: PLACES.motel, status: PLACE_STATUS.open });
  assert.equal(usePlace(town, p), true);
  const nextMorning = HOUR_MS * (24 + CLOCK.periodStartHours.morning);
  assert.equal(p.away.returnAt, nextMorning);
  town.clock.ms = p.away.returnAt;
  p.x = 0;
  p.y = 0;
  returnDuePeople(town);
  assert.equal(p.hp, 20 + Math.round(100 * LIVING.sleepHealRatio));
  assert.equal(p.x, TOWN_MAP.entrances.motel.x);
  assert.equal(p.y, TOWN_MAP.entrances.motel.y);

  const late = atMotel(resident(2, { hp: 90 }));
  const t2 = townAt(24 + 2, [late]);
  assert.equal(startSleeping(t2, late), true);
  assert.equal(late.away.returnAt, nextMorning);
  t2.clock.ms = late.away.returnAt;
  returnDuePeople(t2);
  assert.equal(late.hp, Math.min(100, 90 + Math.round(100 * LIVING.sleepHealRatio)));
});

test('暗転：24時間後ちょうどに戻り、モーテルの入口で HP 50%・スタミナ最大。0枚なら1枚、3枚なら3枚のまま', () => {
  const broke = resident(1, { hp: 0, stamina: 10, coins: 0 });
  const rich = resident(2, { hp: 0, stamina: 10, coins: 3 });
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
    assert.equal(p.stamina, 100);
    assert.equal(isAway(p), false);
  }
  assert.equal(broke.coins, COIN.wakeCoins);
  assert.equal(rich.coins, 3);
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
