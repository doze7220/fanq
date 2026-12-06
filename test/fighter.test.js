/** 責務: 戦闘中の一人の状態（js/rules/fighter.js）の作成・パンチの進み方・入力の受け付け・歩き・動きの移り変わりと、tuning.js の数値の関係を確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FIGHTER_ACTIONS as A,
  PUNCH_KINDS,
  NO_INPUT,
  createFighter,
  setAction,
  forwardFromScreen,
  stepFighter,
  finishWalk,
} from '../js/rules/fighter.js';
import { playerStats } from '../js/rules/fighterStats.js';
import { BATTLE, PUNCH, BATTLE_VIEW } from '../js/tuning.js';

/** テストの1ティックの長さ（ミリ秒）。小数の誤差が出ない値にしてある。 */
const DT = 10;

/**
 * テスト用にそのティックの入力を作る。
 * @param {Object} input 上書きする項目
 * @returns {import('../js/rules/fighter.js').BattleInput} そのティックの入力
 */
function keys(input) {
  return { ...NO_INPUT, ...input };
}

/**
 * 指定の向きの人を作る（省略すると右向き）。
 * @param {number} [facing] 向き（1 が右、-1 が左）
 * @returns {import('../js/rules/fighter.js').Fighter} 立っている人
 */
function make(facing = 1) {
  return createFighter({ stats: playerStats() }, 100, facing);
}

/**
 * 何も押さずに、指定の時間だけティックを進める。当たる瞬間に来たパンチの種類を集めて返す。
 * @param {import('../js/rules/fighter.js').Fighter} fighter 戦う人
 * @param {number} ms 進める時間（ミリ秒）
 * @returns {string[]} 当たる瞬間に来たパンチの種類
 */
function run(fighter, ms) {
  const landed = [];
  for (let t = 0; t < ms; t += DT) {
    const r = stepFighter(fighter, NO_INPUT, DT);
    if (r.landed !== null) landed.push(r.landed);
  }
  return landed;
}

test('createFighter: 作った直後の項目、hp の省略は最大', () => {
  const stats = playerStats();
  const f = createFighter({ stats }, 33, -1);
  assert.equal(f.x, 33);
  assert.equal(f.facing, -1);
  assert.equal(f.action, A.idle);
  assert.equal(f.actionMs, 0);
  assert.equal(f.actionLengthMs, null);
  assert.equal(f.punch, null);
  assert.equal(f.holdingBack, false);
  assert.equal(f.walked, 0);
  assert.equal(f.struck, null);
  assert.equal(f.hp, stats.maxHp);
  assert.equal(createFighter({ stats, hp: 3 }, 0, 1).hp, 3);
});

test('forwardFromScreen: 右向きは右が前、左向きは左が前、0 は 0', () => {
  const right = make(1);
  const left = make(-1);
  assert.equal(forwardFromScreen(right, 1), 1);
  assert.equal(forwardFromScreen(right, -1), -1);
  assert.equal(forwardFromScreen(left, 1), -1);
  assert.equal(forwardFromScreen(left, -1), 1);
  assert.equal(Object.is(forwardFromScreen(left, 0), 0), true);
});

test('ジャブ: 出から始まり、extendMs で landed を返して戻りへ、戻りが終われば待機', () => {
  const f = make();
  const first = stepFighter(f, keys({ punch: PUNCH_KINDS.jab }), DT);
  assert.equal(first.landed, null);
  assert.equal(first.step, 0);
  assert.equal(f.action, A.extend);
  assert.equal(f.punch, 'jab');
  assert.equal(f.actionLengthMs, PUNCH.jab.extendMs);
  let landedAt = null;
  let t = 0;
  while (f.action === A.extend) {
    t += DT;
    const r = stepFighter(f, NO_INPUT, DT);
    if (r.landed !== null) landedAt = { kind: r.landed, t };
  }
  assert.deepEqual(landedAt, { kind: 'jab', t: PUNCH.jab.extendMs });
  assert.equal(f.action, A.recovery);
  assert.equal(f.actionLengthMs, PUNCH.jab.recoveryMs);
  assert.equal(f.punch, 'jab');
  assert.deepEqual(run(f, PUNCH.jab.recoveryMs), []);
  assert.equal(f.action, A.idle);
  assert.equal(f.punch, null);
});

test('ストレート: 振りかぶり → 出 → windupMs + extendMs で landed を返す', () => {
  const f = make();
  stepFighter(f, keys({ punch: PUNCH_KINDS.straight }), DT);
  assert.equal(f.action, A.windup);
  assert.equal(f.actionLengthMs, PUNCH.straight.windupMs);
  let t = 0;
  let landedAt = null;
  let sawExtend = false;
  while (t < 2000 && f.action !== A.recovery) {
    t += DT;
    const r = stepFighter(f, NO_INPUT, DT);
    if (f.action === A.extend) sawExtend = true;
    if (r.landed !== null) landedAt = { kind: r.landed, t };
  }
  assert.equal(sawExtend, true);
  assert.deepEqual(landedAt, { kind: 'straight', t: PUNCH.straight.windupMs + PUNCH.straight.extendMs });
  assert.equal(f.actionLengthMs, PUNCH.straight.recoveryMs);
});

test('戻りの間の punch は捨てる（明けても出ない）、戻りが終わったティックの punch は出る', () => {
  const f = make();
  stepFighter(f, keys({ punch: 'jab' }), DT);
  run(f, PUNCH.jab.extendMs);
  assert.equal(f.action, A.recovery);
  stepFighter(f, keys({ punch: 'jab' }), DT);
  assert.equal(f.action, A.recovery);
  run(f, PUNCH.jab.recoveryMs - 2 * DT);
  assert.equal(f.action, A.recovery);
  // 戻りが終わるティックの入力
  const r = stepFighter(f, keys({ punch: 'straight' }), DT);
  assert.equal(r.landed, null);
  assert.equal(f.action, A.windup);
  assert.equal(f.punch, 'straight');
});

test('戻りの間に押した分は、明けても出ない', () => {
  const f = make();
  stepFighter(f, keys({ punch: 'jab' }), DT);
  run(f, PUNCH.jab.extendMs);
  stepFighter(f, keys({ punch: 'straight' }), DT);
  run(f, PUNCH.jab.recoveryMs);
  assert.equal(f.action, A.idle);
});

test('のけぞり・よろけ・ガードの硬直・ダウンの間の punch は捨てる', () => {
  for (const [action, len] of [
    [A.flinch, BATTLE.flinchMs],
    [A.stagger, BATTLE.staggerMs],
    [A.guard, BATTLE.guardMs],
    [A.down, null],
  ]) {
    const f = make();
    setAction(f, action, len);
    const r = stepFighter(f, keys({ punch: 'jab', move: 1 }), DT);
    assert.equal(r.landed, null);
    assert.equal(r.step, 0);
    assert.equal(f.action, action);
    assert.equal(f.punch, null);
  }
  // 明けても出ない
  const f = make();
  setAction(f, A.flinch, BATTLE.flinchMs);
  stepFighter(f, keys({ punch: 'jab' }), DT);
  run(f, BATTLE.flinchMs);
  assert.equal(f.action, A.idle);
});

test('パンチの間は歩かない（step が 0、holdingBack は偽）', () => {
  const f = make();
  const r = stepFighter(f, keys({ punch: 'jab', move: -1 }), DT);
  assert.equal(r.step, 0);
  assert.equal(f.holdingBack, false);
  const r2 = stepFighter(f, keys({ move: -1 }), DT);
  assert.equal(r2.step, 0);
  assert.equal(f.holdingBack, false);
});

test('step: 前は walkForwardSpeed・後ろは walkBackSpeed、facing で符号が変わる', () => {
  const right = make(1);
  const left = make(-1);
  const fwd = (BATTLE.walkForwardSpeed * DT) / 1000;
  const back = (BATTLE.walkBackSpeed * DT) / 1000;
  assert.equal(stepFighter(right, keys({ move: 1 }), DT).step, fwd);
  assert.equal(stepFighter(right, keys({ move: -1 }), DT).step, -back);
  assert.equal(stepFighter(left, keys({ move: 1 }), DT).step, -fwd);
  assert.equal(stepFighter(left, keys({ move: -1 }), DT).step, back);
  assert.equal(stepFighter(right, NO_INPUT, DT).step, 0);
});

test('holdingBack: 歩ける状態で move: -1 のときだけ真', () => {
  const f = make();
  stepFighter(f, keys({ move: -1 }), DT);
  assert.equal(f.holdingBack, true);
  stepFighter(f, keys({ move: 0 }), DT);
  assert.equal(f.holdingBack, false);
  stepFighter(f, keys({ move: 1 }), DT);
  assert.equal(f.holdingBack, false);
  const g = make();
  setAction(g, A.flinch, BATTLE.flinchMs);
  stepFighter(g, keys({ move: -1 }), DT);
  assert.equal(g.holdingBack, false);
  const w = make();
  stepFighter(w, keys({ move: -1 }), DT);
  finishWalk(w, -1);
  assert.equal(w.action, A.walk);
  stepFighter(w, keys({ move: -1 }), DT);
  assert.equal(w.holdingBack, true);
});

test('finishWalk: 動けば walk と walked が増え、動かなければ idle', () => {
  const f = make();
  finishWalk(f, 0);
  assert.equal(f.action, A.idle);
  finishWalk(f, 2);
  assert.equal(f.action, A.walk);
  assert.equal(f.walked, 2);
  finishWalk(f, -1.5);
  assert.equal(f.action, A.walk);
  assert.equal(f.walked, 3.5);
  finishWalk(f, 0);
  assert.equal(f.action, A.idle);
  assert.equal(f.walked, 3.5);
});

test('finishWalk: idle・walk 以外の動きは替えない', () => {
  const f = make();
  stepFighter(f, keys({ punch: 'jab' }), DT);
  finishWalk(f, 3);
  assert.equal(f.action, A.extend);
  assert.equal(f.walked, 0);
});

test('端で後ろを押し続けても idle（holdingBack は真のまま）', () => {
  const f = make();
  stepFighter(f, keys({ move: -1 }), DT);
  finishWalk(f, 0);
  assert.equal(f.action, A.idle);
  assert.equal(f.holdingBack, true);
});

test('setAction: パンチ以外への移りで punch を null に戻し、パンチの動きでは残す', () => {
  const f = make();
  stepFighter(f, keys({ punch: 'straight' }), DT);
  setAction(f, A.extend, PUNCH.straight.extendMs);
  assert.equal(f.punch, 'straight');
  setAction(f, A.recovery, PUNCH.straight.recoveryMs);
  assert.equal(f.punch, 'straight');
  setAction(f, A.flinch, BATTLE.flinchMs);
  assert.equal(f.punch, null);
  assert.equal(f.actionMs, 0);
  assert.equal(f.actionLengthMs, BATTLE.flinchMs);
});

test('出・振りかぶりの途中でのけぞると、そのパンチは出ない', () => {
  const f = make();
  stepFighter(f, keys({ punch: 'jab' }), DT);
  setAction(f, A.flinch, BATTLE.flinchMs);
  assert.deepEqual(run(f, PUNCH.jab.extendMs + BATTLE.flinchMs), []);
  assert.equal(f.action, A.idle);
});

test('PUNCH の鍵は PUNCH_KINDS の値と同じ', () => {
  assert.deepEqual(Object.keys(PUNCH).sort(), Object.values(PUNCH_KINDS).sort());
  for (const [key, value] of Object.entries(PUNCH_KINDS)) assert.equal(key, value);
});

test('tuning.js の数値の関係', () => {
  const { jab, straight } = PUNCH;
  assert.ok(jab.windupMs + jab.extendMs < straight.windupMs + straight.extendMs);
  assert.ok(jab.reach < straight.reach);
  const startGap = BATTLE_VIEW.npcX - BATTLE_VIEW.playerX - 2 * BATTLE.bodyHalfWidth;
  assert.ok(startGap > straight.reach);
  assert.ok(BATTLE.flinchMs < jab.recoveryMs + jab.extendMs);
  assert.ok(BATTLE.flinchMs < BATTLE.staggerMs);
  assert.ok(BATTLE.staggerDamageRatio > 1);
  assert.ok(BATTLE.walkForwardSpeed > BATTLE.walkBackSpeed);
  const ratio = straight.damage / jab.damage;
  assert.ok(ratio >= 2 && ratio <= 3);
});
