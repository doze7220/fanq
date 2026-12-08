/** 責務: 描画なしの戦闘（js/rules/battleAuto.js）が必ず決着すること・同じ種で同じ結果になること・渡した HP から始まること・少しずつ進めても早回しと同じ結果になること・渡した舞台から始まることを確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { runAutoBattle, createAutoBattle, advanceAutoBattle } from '../js/rules/battleAuto.js';
import { npcProfile } from '../js/rules/roster.js';
import { rollNpcStyle } from '../js/rules/npcFighting.js';
import { createRng } from '../js/rules/rng.js';
import { BATTLE, NPC, NPC_SMARTS, TOWN } from '../js/tuning.js';
import { parseTownMap } from '../js/rules/townMap.js';
import { stageFromTown } from '../js/rules/townStage.js';
import { standardStage } from '../js/rules/battleStage.js';

/**
 * 試す種の並び。
 * @type {readonly number[]}
 */
const SEEDS = Object.freeze([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);

/**
 * 決着の理由の一覧。
 * @type {readonly string[]}
 */
const REASONS = Object.freeze(['ko', 'doubleKo', 'timeUp']);

/**
 * 乱数で NPC を1人選び、そのステータスと戦い方を作る。
 * @param {{ int: function(number): number, range: function(number, number): number }} rng 乱数
 * @returns {{ stats: object, style: object }} 1人分の材料
 */
function rollOne(rng) {
  const profile = npcProfile(1 + rng.int(NPC.count));
  return { stats: profile.stats, style: rollNpcStyle(rng, profile.smarts) };
}

/**
 * 種から、乱数で選んだ NPC 二人（ステータスは npcProfile、戦い方は rollNpcStyle に頭のよさを渡して作る）を作る。
 * @param {number} seed 種
 * @returns {Array<{ stats: object, style: object }>} 二人の材料
 */
function rollFighters(seed) {
  const rng = createRng(seed);
  return [
    rollOne(rng),
    rollOne(rng),
  ];
}

test('いくつもの種で、早回しは必ず決着する', () => {
  let decided = 0;
  for (const seed of SEEDS) {
    const outcome = runAutoBattle({ fighters: rollFighters(seed), seed });
    assert.ok([0, 1, null].includes(outcome.winner), `seed ${seed}: winner ${outcome.winner}`);
    assert.ok(REASONS.includes(outcome.reason), `seed ${seed}: reason ${outcome.reason}`);
    assert.equal(outcome.fighters.length, 2);
    if (outcome.reason === 'ko') {
      assert.notEqual(outcome.winner, null);
      assert.equal(outcome.fighters[1 - outcome.winner].hp, 0);
      assert.ok(outcome.fighters[outcome.winner].hp > 0);
    }
    decided++;
  }
  assert.equal(decided, SEEDS.length);
});

test('同じ種なら同じ結果になる', () => {
  for (const seed of SEEDS) {
    const a = runAutoBattle({ fighters: rollFighters(seed), seed });
    const b = runAutoBattle({ fighters: rollFighters(seed), seed });
    assert.deepEqual(a, b);
  }
});

test('fighters に渡した HP で始まる（最大から始まっていない）', () => {
  const stepMs = BATTLE.simStepMs;
  const style = rollNpcStyle(createRng(1), NPC_SMARTS[0]);
  const stats = { maxHp: 100, power: 1 };
  const starts = [{ hp: 40 }, { hp: 70 }];
  const outcome = runAutoBattle({
    fighters: starts.map((start) => ({ stats, style, ...start })),
    seed: 1,
    stepMs,
    timeLimitMs: stepMs,
  });
  assert.equal(outcome.reason, 'timeUp');
  assert.equal(outcome.winner, null);
  for (let i = 0; i < 2; i++) {
    assert.equal(outcome.fighters[i].hp, starts[i].hp);
    assert.ok(outcome.fighters[i].hp < stats.maxHp);
  }
});

/**
 * 決着するまで dt ずつ advanceAutoBattle を呼んで、結果を得る。
 * @param {number} seed 種
 * @param {number} dt 1回に渡す経過時間（ミリ秒）
 * @returns {import('../js/rules/battle.js').BattleOutcome} 結果
 */
function advanceToEnd(seed, dt) {
  const auto = createAutoBattle({ fighters: rollFighters(seed), seed });
  const maxCalls = Math.ceil((BATTLE.timeLimitMs * 2) / dt) + 10;
  for (let i = 0; i < maxCalls; i++) {
    const outcome = advanceAutoBattle(auto, dt);
    if (outcome) return outcome;
  }
  assert.fail(`seed ${seed}: 決着しなかった`);
}

test('少しずつ進めた結果は、同じ材料・同じ種の runAutoBattle と同じ（1000/60 ms ずつ・100 ms ずつ）', () => {
  for (const seed of SEEDS) {
    const expected = runAutoBattle({ fighters: rollFighters(seed), seed });
    assert.deepEqual(advanceToEnd(seed, 1000 / 60), expected, `seed ${seed}: 1000/60 ms`);
    assert.deepEqual(advanceToEnd(seed, 100), expected, `seed ${seed}: 100 ms`);
  }
});

/**
 * 地図から作った舞台（二人の間は開けた所。プレイヤー側が右に立つ）。
 * @returns {import('../js/rules/battleStage.js').BattleStage} 舞台
 */
function mapStage() {
  const tile = TOWN.tileDots;
  const rows = [];
  for (let r = 0; r < 3; r += 1) rows.push((r === 0 ? '@' : ',') + ','.repeat(29));
  const map = parseTownMap(rows);
  const y = 2 * tile;
  return stageFromTown(map, { x: 16 * tile, y }, { x: 14 * tile, y });
}

test('地図から作った舞台を渡しても、必ず決着し、同じ種で同じ結果になる', () => {
  const stage = mapStage();
  for (const seed of SEEDS) {
    const a = runAutoBattle({ fighters: rollFighters(seed), seed, stage });
    const b = runAutoBattle({ fighters: rollFighters(seed), seed, stage });
    assert.ok(REASONS.includes(a.reason), `seed ${seed}: reason ${a.reason}`);
    assert.deepEqual(a, b);
    for (const f of a.fighters) assert.ok(f.x >= stage.left && f.x <= stage.right);
  }
});

test('地図から作った舞台でも、少しずつ進めた結果は runAutoBattle と同じ', () => {
  const stage = mapStage();
  for (const seed of SEEDS.slice(0, 8)) {
    const expected = runAutoBattle({ fighters: rollFighters(seed), seed, stage });
    for (const dt of [1000 / 60, 100]) {
      const auto = createAutoBattle({ fighters: rollFighters(seed), seed, stage });
      let outcome = null;
      for (let i = 0; i < Math.ceil((BATTLE.timeLimitMs * 2) / dt) + 10 && !outcome; i++) outcome = advanceAutoBattle(auto, dt);
      assert.deepEqual(outcome, expected, `seed ${seed}: dt ${dt}`);
    }
  }
});

test('渡した舞台の始まりの立ち位置・向きで始まる（舞台を省略すると決まった舞台）', () => {
  const stage = mapStage();
  const auto = createAutoBattle({ fighters: rollFighters(1), seed: 1, stage });
  assert.equal(auto.battle.stage, stage);
  assert.deepEqual(auto.battle.fighters.map((f) => f.x), stage.startXs);
  assert.equal(auto.battle.fighters[0].facing, -1);
  const plain = createAutoBattle({ fighters: rollFighters(1), seed: 1 });
  assert.deepEqual(plain.battle.stage, standardStage());
});

test('stepMs 未満の dt では試合が進まない', () => {
  const auto = createAutoBattle({ fighters: rollFighters(1), seed: 1 });
  assert.equal(advanceAutoBattle(auto, BATTLE.simStepMs - 1), null);
  assert.equal(auto.battle.elapsedMs, 0);
  assert.equal(advanceAutoBattle(auto, 1), null);
  assert.equal(auto.battle.elapsedMs, BATTLE.simStepMs);
});

test('決着の後に呼んでも結果が変わらない', () => {
  const auto = createAutoBattle({ fighters: rollFighters(3), seed: 3 });
  let outcome = null;
  while (!outcome) outcome = advanceAutoBattle(auto, 100);
  const elapsed = auto.battle.elapsedMs;
  const snapshot = JSON.parse(JSON.stringify(outcome));
  assert.deepEqual(advanceAutoBattle(auto, 1000), snapshot);
  assert.deepEqual(advanceAutoBattle(auto, 0), snapshot);
  assert.equal(auto.battle.elapsedMs, elapsed);
});
