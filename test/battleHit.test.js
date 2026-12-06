/** 責務: 当たる瞬間の解決とダメージの計算（js/rules/battleHit.js）のヒット・ガード・のけぞり・ダウンを確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { FIGHTER_ACTIONS as A, createFighter, setAction } from '../js/rules/fighter.js';
import { playerStats } from '../js/rules/fighterStats.js';
import { resolveHit } from '../js/rules/battleHit.js';
import { BATTLE, PUNCH } from '../js/tuning.js';

/**
 * テスト用に戦う人を作る。
 * @param {Object} [setup] createFighter に渡す hp・stamina と、stats の上書き
 * @returns {import('../js/rules/fighter.js').Fighter} 戦う人
 */
function make(setup = {}) {
  return createFighter({ ...setup, stats: { ...playerStats(), ...(setup.stats ?? {}) } });
}

/**
 * 攻撃した側を、当たる瞬間に戻りに入った状態にする。
 * @param {import('../js/rules/fighter.js').Fighter} f 攻撃した側
 * @returns {void}
 */
function toRecovery(f) {
  setAction(f, A.recovery, PUNCH.recoveryMs);
}

test('ガード中の相手は HP もスタミナも減らない', () => {
  const a = make();
  const d = make();
  setAction(d, A.guard, null);
  toRecovery(a);
  const r = resolveHit(a, d, 500);
  assert.equal(r.kind, 'guard');
  assert.equal(r.hpDamage, 0);
  assert.equal(d.hp, d.stats.maxHp);
  assert.equal(d.stamina, d.stats.maxStamina);
  assert.equal(d.action, A.guard);
  assert.deepEqual(d.struck, { kind: 'guard', atMs: 500 });
});

test('ヒットで HP が damage × power の丸めだけ減る（power を変えた人で確かめる）', () => {
  for (const power of [0.8, 1, 1.25]) {
    const a = make({ stats: { power } });
    const d = make();
    toRecovery(a);
    const r = resolveHit(a, d, 0);
    const expected = Math.max(BATTLE.minDamage, Math.round(PUNCH.damage * power));
    assert.equal(r.kind, 'hit');
    assert.equal(r.hpDamage, expected);
    assert.equal(d.hp, d.stats.maxHp - expected);
  }
});

test('ダメージは minDamage を下限にする', () => {
  const a = make({ stats: { power: 0.01 } });
  const d = make();
  toRecovery(a);
  resolveHit(a, d, 0);
  assert.equal(d.hp, d.stats.maxHp - BATTLE.minDamage);
});

test('待機・振りかぶり・戻りで受けるとのけぞる（長さは flinchMs）', () => {
  for (const action of [A.idle, A.windup, A.recovery]) {
    const a = make();
    const d = make();
    if (action !== A.idle) setAction(d, action, action === A.recovery ? PUNCH.recoveryMs : null);
    toRecovery(a);
    resolveHit(a, d, 0);
    assert.equal(d.action, A.flinch);
    assert.equal(d.actionLengthMs, BATTLE.flinchMs);
    assert.equal(d.actionMs, 0);
  }
});

test('振りかぶりの途中で受けるとサイクルが消え、払ったスタミナは戻らない', () => {
  const a = make();
  const d = make({ stamina: 50 });
  setAction(d, A.windup, null);
  d.mashCount = 3;
  toRecovery(a);
  resolveHit(a, d, 0);
  assert.equal(d.action, A.flinch);
  assert.equal(d.mashCount, 0);
  assert.equal(d.stamina, 50);
});

test('すでにのけぞり中なら残りと新しい長さの長い方になる', () => {
  const a = make();
  const d = make();
  setAction(d, A.flinch, BATTLE.flinchMs);
  d.actionMs = 100;
  toRecovery(a);
  resolveHit(a, d, 0);
  assert.equal(d.action, A.flinch);
  assert.equal(d.actionLengthMs, BATTLE.flinchMs);
  assert.equal(d.actionMs, 0);

  const b = make();
  const e = make();
  setAction(e, A.flinch, BATTLE.flinchMs * 3);
  e.actionMs = 100;
  toRecovery(b);
  resolveHit(b, e, 0);
  assert.equal(e.actionLengthMs, BATTLE.flinchMs * 3 - 100);
});

test('息切れ中に受けると HP は減り、息切れのまま', () => {
  const a = make();
  const d = make();
  setAction(d, A.winded, BATTLE.windedMs);
  d.actionMs = 300;
  toRecovery(a);
  const r = resolveHit(a, d, 0);
  assert.equal(r.kind, 'hit');
  assert.ok(d.hp < d.stats.maxHp);
  assert.equal(d.action, A.winded);
  assert.equal(d.actionLengthMs, BATTLE.windedMs);
  assert.equal(d.actionMs, 300);
});

test('HP が 0 になるとダウンする', () => {
  const a = make();
  const d = make({ hp: 1 });
  toRecovery(a);
  resolveHit(a, d, 0);
  assert.equal(d.hp, 0);
  assert.equal(d.action, A.down);
});

test('ヒットの struck が { kind, atMs } で入る', () => {
  const a = make();
  const d = make();
  toRecovery(a);
  resolveHit(a, d, 1234);
  assert.deepEqual(d.struck, { kind: 'hit', atMs: 1234 });
});

test('攻撃した側の状態は変わらない', () => {
  const a = make();
  const d = make();
  toRecovery(a);
  const before = JSON.stringify(a);
  resolveHit(a, d, 0);
  assert.equal(JSON.stringify(a), before);
});
