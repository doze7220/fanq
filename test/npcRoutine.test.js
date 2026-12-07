/** 責務: NPC の一日の予定（js/rules/npcRoutine.js）の、行き先の決め方・入口まで歩いて食べる／寝る・着けないときのその場でのいなくなり・やり取りの間の道のりの求め直し・戻ったあとの初期化を確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { CLOCK, LIVING, NPC } from '../js/tuning.js';
import { HOUR_MS, advanceClock, createClock, hoursToMs } from '../js/rules/clock.js';
import { createCoinExchange } from '../js/rules/coinExchange.js';
import { createPerson } from '../js/rules/people.js';
import { createRng } from '../js/rules/rng.js';
import { parseTownMap, TOWN_MAP } from '../js/rules/townMap.js';
import { canStand } from '../js/rules/walkable.js';
import { createWander, standCandidates } from '../js/rules/npcWander.js';
import { AWAY_REASONS, PLACES, equipLiving, isAway, returnDuePeople } from '../js/rules/living.js';
import { equipRoutine, forgetPath, holdRoutine, resetRoutine, routineGoal, stepRoutine } from '../js/rules/npcRoutine.js';

/** テストの1ティックの長さ（ミリ秒）。 */
const DT = 1000 / 60;

/** 時間帯の始まりの時（区切りを変えても期待する時間帯が保たれるよう、時刻はここから作る）。 */
const S = CLOCK.periodStartHours;

/**
 * 予定の項目まで持つ NPC を作る。
 * @param {{ x: number, y: number }} at 足元の位置
 * @param {number} [hp] HP（省略すると最大HP）
 * @returns {object} NPC
 */
function makeNpc(at, hp) {
  const npc = {
    ...createPerson({ id: 1, x: at.x, y: at.y, look: 1 }),
    stats: { maxHp: 100, power: 10 },
    hp: hp ?? 100,
    coins: 1,
    wander: createWander(),
  };
  equipLiving(npc);
  equipRoutine(npc);
  return npc;
}

/**
 * 街の形（map・rng・candidates・clock・exchange・people）を作る。
 * @param {object} map 地図
 * @param {number} hour 始まりの時
 * @param {object} npc NPC
 * @returns {object} 街
 */
function townOf(map, hour, npc) {
  return { map, rng: createRng(7), candidates: standCandidates(map), clock: createClock(hour), exchange: createCoinExchange(), people: [npc] };
}

/**
 * NPC が着くか errandMaxMs の倍の時間が過ぎるまで、時刻と一緒に stepRoutine を進める。毎回 canStand を確かめる。
 * @param {object} town 街
 * @param {object} npc NPC
 * @returns {number} 進めたミリ秒
 */
function runUntilAway(town, npc) {
  let elapsed = 0;
  while (!isAway(npc) && elapsed <= LIVING.errandMaxMs * 2) {
    advanceClock(town.clock, DT);
    stepRoutine(town, npc, DT);
    elapsed += DT;
    assert.ok(canStand(town.map, npc.x, npc.y), '毎回立てる所にいる');
  }
  return elapsed;
}

/**
 * 入口が壁で閉じたモーテルの地図。
 * @returns {Readonly<object>} 地図
 */
function closedMotelMap() {
  return parseTownMap([
    ',,,,,,,,mmm,',
    ',,,,,,,,mmm,',
    ',,,,,,,,MMM,',
    ',,@,,,,,M2M,',
    ',,,,,,,,u,u,',
    ',,,,,,,,uuu,',
    ',,,,,,,,,,,,',
  ]);
}

test('routineGoal: HP が npcSleepHpRatio 未満なら時間帯を問わず motel、間なら diner（その時間帯にもう食べていれば null・次の時間帯にはまた diner）、満タンなら夜も null', () => {
  const sleepy = Math.floor(100 * LIVING.npcSleepHpRatio) - 1;
  const hungry = Math.floor(100 * (LIVING.npcSleepHpRatio + LIVING.npcHungryHpRatio) / 2);
  const hours = [S.morning + 1, S.noon + 1, S.night + 1, (S.morning + 23) % 24];
  const npc = makeNpc({ x: 100, y: 100 }, sleepy);
  const at = (hour) => townOf(TOWN_MAP, hour, npc);
  for (const h of hours) assert.equal(routineGoal(at(h), npc), PLACES.motel);
  npc.hp = hungry;
  for (const h of hours) assert.equal(routineGoal(at(h), npc), PLACES.diner);
  npc.hp = 100;
  for (const h of hours) assert.equal(routineGoal(at(h), npc), null);
  // もう食べた（その時間帯の番号を覚えている）。次の時間帯にはまた diner。
  npc.hp = hungry;
  const town = at(S.noon + 1);
  stepRoutineToAte(town, npc);
  npc.hp = hungry;
  assert.equal(routineGoal(town, npc), null);
  town.clock.ms = hoursToMs(S.night + 1);
  assert.equal(routineGoal(town, npc), PLACES.diner);
  // HP が足りなくてもモーテルの入口が無い地図では diner。
  const noMotel = { ...TOWN_MAP, entrances: { ...TOWN_MAP.entrances, motel: null } };
  const other = makeNpc({ x: 100, y: 100 }, sleepy);
  assert.equal(routineGoal(townOf(noMotel, S.noon + 1, other), other), PLACES.diner);
});

/**
 * その時間帯にもう食べたことにする（食べる口を通して lastAteStamp を入れる）。
 * @param {object} town 街
 * @param {object} npc NPC
 * @returns {void}
 */
function stepRoutineToAte(town, npc) {
  npc.x = TOWN_MAP.entrances.diner.x;
  npc.y = TOWN_MAP.entrances.diner.y;
  runUntilAway(town, npc);
  assert.equal(npc.away.reason, AWAY_REASONS.eat);
  npc.away = null;
}

test('stepRoutine: HP が npcSleepHpRatio 未満の NPC は朝でも毎回立てる所を歩き、errandMaxMs より前にモーテルの入口で寝て、寝始め + sleepHours 時間に戻る予定になる', () => {
  const candidates = standCandidates(TOWN_MAP);
  const sleepy = Math.floor(100 * LIVING.npcSleepHpRatio) - 1;
  for (const i of [0, Math.floor(candidates.length / 3), Math.floor(candidates.length / 2), candidates.length - 1]) {
    const npc = makeNpc(candidates[i], sleepy);
    const town = townOf(TOWN_MAP, S.morning + 1, npc);
    const elapsed = runUntilAway(town, npc);
    assert.ok(elapsed < LIVING.errandMaxMs, `着くのが errandMaxMs より前（候補${i}）`);
    assert.equal(npc.away.reason, AWAY_REASONS.sleep);
    assert.equal(npc.away.place, PLACES.motel);
    assert.equal(npc.away.returnAt, town.clock.ms + hoursToMs(LIVING.sleepHours));
    assert.equal(npc.errand, null);
    assert.ok(Math.hypot(npc.x - TOWN_MAP.entrances.motel.x, npc.y - TOWN_MAP.entrances.motel.y) <= LIVING.entranceDots);
  }
});

test('stepRoutine: HP が間の値の NPC は朝もダイナーの入口に向かい、食べると戻る時刻は着いた時刻 + eatHours 時間', () => {
  const candidates = standCandidates(TOWN_MAP);
  const hungry = Math.floor(100 * (LIVING.npcSleepHpRatio + LIVING.npcHungryHpRatio) / 2);
  const npc = makeNpc(candidates[Math.floor(candidates.length / 2)], hungry);
  const town = townOf(TOWN_MAP, S.morning + 1, npc);
  runUntilAway(town, npc);
  assert.equal(npc.away.reason, AWAY_REASONS.eat);
  assert.equal(npc.away.place, PLACES.diner);
  assert.equal(npc.away.returnAt, town.clock.ms + HOUR_MS * LIVING.eatHours);
  assert.equal(npc.errand, null);
  town.clock.ms = npc.away.returnAt;
  const before = npc.wander;
  assert.deepEqual(returnDuePeople(town), [npc]);
  resetRoutine(npc);
  assert.equal(npc.errand, null);
  assert.notEqual(npc.wander, before);
});

test('stepRoutine: HP が満タンの NPC は夜の始まりから終わりまで時刻と進めても、いなくならず用事も持たない', () => {
  const candidates = standCandidates(TOWN_MAP);
  const npc = makeNpc(candidates[Math.floor(candidates.length / 2)]);
  const town = townOf(TOWN_MAP, S.night, npc);
  const nightMs = hoursToMs(24 + S.morning - S.night);
  for (let elapsed = 0; elapsed < nightMs; elapsed += DT) {
    advanceClock(town.clock, DT);
    stepRoutine(town, npc, DT);
    assert.equal(isAway(npc), false);
    assert.equal(npc.errand, null);
  }
});

test('stepRoutine: 入口が壁で閉じたモーテルには着けず、errandMaxMs を過ぎたところでその場でいなくなる', () => {
  const map = closedMotelMap();
  assert.ok(map.entrances.motel);
  const npc = makeNpc({ x: map.playerStart.x, y: map.playerStart.y }, 1);
  const town = townOf(map, S.night + 1, npc);
  let elapsed = 0;
  while (!isAway(npc) && elapsed <= LIVING.errandMaxMs * 2) {
    advanceClock(town.clock, DT);
    stepRoutine(town, npc, DT);
    elapsed += DT;
    assert.ok(canStand(map, npc.x, npc.y));
  }
  assert.ok(isAway(npc));
  assert.ok(elapsed > LIVING.errandMaxMs);
  assert.ok(elapsed <= LIVING.errandMaxMs + DT * 2);
  assert.equal(npc.away.reason, AWAY_REASONS.sleep);
  assert.equal(npc.away.x, npc.x);
  assert.equal(npc.away.y, npc.y);
});

test('holdRoutine: 止まって道のりを null にし（歩いた時間は増えない）、次の stepRoutine で求め直して入口に向かう', () => {
  const candidates = standCandidates(TOWN_MAP);
  const npc = makeNpc(candidates[0], 1);
  const town = townOf(TOWN_MAP, S.night + 1, npc);
  for (let i = 0; i < 10; i += 1) stepRoutine(town, npc, DT);
  assert.ok(npc.errand.path);
  const walkMs = npc.errand.walkMs;
  const { x, y } = npc;
  holdRoutine(TOWN_MAP, npc, DT);
  assert.equal(npc.errand.path, null);
  assert.equal(npc.errand.walkMs, walkMs);
  assert.equal(npc.moving, false);
  assert.deepEqual({ x: npc.x, y: npc.y }, { x, y });
  stepRoutine(town, npc, DT);
  assert.ok(npc.errand.path);
  assert.ok(npc.x !== x || npc.y !== y);
  assert.ok(Math.abs(npc.x - x) + Math.abs(npc.y - y) <= (NPC.walkSpeed * DT) / 1000 + 1e-9);
  forgetPath(npc);
  assert.equal(npc.errand.path, null);
  const idle = makeNpc(candidates[0]);
  forgetPath(idle);
  holdRoutine(TOWN_MAP, idle, DT);
  assert.equal(idle.errand, null);
});

test('stepRoutine: 行き先が無いときは用事を消してうろつく。resetRoutine でうろつきを作り直し用事を無くす', () => {
  const candidates = standCandidates(TOWN_MAP);
  const npc = makeNpc(candidates[5]);
  const town = townOf(TOWN_MAP, S.morning + 1, npc);
  npc.errand = { place: PLACES.diner, path: [], walkMs: 5 };
  stepRoutine(town, npc, DT);
  assert.equal(npc.errand, null);
  assert.equal(npc.wander.mode, 'walk');
  const before = npc.wander;
  npc.errand = { place: PLACES.motel, path: null, walkMs: 1 };
  resetRoutine(npc);
  assert.equal(npc.errand, null);
  assert.notEqual(npc.wander, before);
  assert.equal(npc.wander.mode, 'rest');
});
