/** 責務: 当たる瞬間の解決とダメージの計算（js/rules/battleHit.js）のヒット・ガード・怯み・ダウンを確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { FIGHTER_ACTIONS as A, createFighter, setAction } from '../js/rules/fighter.js';
import { playerStats } from '../js/rules/fighterStats.js';
import { resolveHit } from '../js/rules/battleHit.js';
import { ATTACKS, BATTLE } from '../js/tuning.js';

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
 * @param {string} id 攻撃の名前
 * @returns {void}
 */
function toRecovery(f, id) {
  setAction(f, A.recovery, ATTACKS[id].recoveryMs, id);
}

/**
 * 相手を攻撃の出の途中にする。
 * @param {import('../js/rules/fighter.js').Fighter} f 相手
 * @param {string} id 攻撃の名前
 * @returns {void}
 */
function toStartup(f, id) {
  setAction(f, A.startup, ATTACKS[id].startupMs, id);
  f.actionMs = 1;
}

test('ガード中の相手は HP が減らずスタミナが guardStaminaDamage 減る', () => {
  for (const id of ['z', 'x', 'c']) {
    const a = make();
    const d = make();
    setAction(d, A.guard, null, null);
    toRecovery(a, id);
    const r = resolveHit(a, d, id, 500);
    assert.equal(r.kind, 'guard');
    assert.equal(d.hp, d.stats.maxHp);
    assert.equal(d.stamina, d.stats.maxStamina - ATTACKS[id].guardStaminaDamage);
    assert.deepEqual(d.struck, { kind: 'guard', attack: id, atMs: 500 });
  }
});

test('ガードされると X・C は recoveryMs + guardedStunMs の硬直、Z は硬直なし', () => {
  for (const id of ['x', 'c']) {
    const a = make();
    const d = make();
    setAction(d, A.guard, null, null);
    toRecovery(a, id);
    resolveHit(a, d, id, 0);
    assert.equal(a.action, A.stun);
    assert.equal(a.attack, id);
    assert.equal(a.actionLengthMs, ATTACKS[id].recoveryMs + ATTACKS[id].guardedStunMs);
  }
  const a = make();
  const d = make();
  setAction(d, A.guard, null, null);
  toRecovery(a, 'z');
  resolveHit(a, d, 'z', 0);
  assert.equal(a.action, A.recovery);
  assert.equal(a.actionLengthMs, ATTACKS.z.recoveryMs);
});

test('ガードでスタミナが 0 になると息切れ', () => {
  const a = make();
  const d = make({ stamina: ATTACKS.z.guardStaminaDamage });
  setAction(d, A.guard, null, null);
  toRecovery(a, 'z');
  resolveHit(a, d, 'z', 0);
  assert.equal(d.stamina, 0);
  assert.equal(d.action, A.winded);
  assert.equal(d.actionLengthMs, BATTLE.windedMs);
});

test('ヒットで HP が damage × power の丸めだけ減る（power を変えた人で確かめる）', () => {
  for (const power of [0.8, 1, 1.25]) {
    for (const id of ['z', 'x', 'c']) {
      const a = make({ stats: { power } });
      const d = make();
      toRecovery(a, id);
      const r = resolveHit(a, d, id, 0);
      const expected = Math.max(BATTLE.minDamage, Math.round(ATTACKS[id].damage * power));
      assert.equal(r.kind, 'hit');
      assert.equal(r.hpDamage, expected);
      assert.equal(d.hp, d.stats.maxHp - expected);
    }
  }
});

test('ダメージは minDamage を下限にする', () => {
  const a = make({ stats: { power: 0.01 } });
  const d = make();
  toRecovery(a, 'z');
  resolveHit(a, d, 'z', 0);
  assert.equal(d.hp, d.stats.maxHp - BATTLE.minDamage);
});

test('Z は怯ませず、X は軽い怯み・C は強い怯み（長さは flinchMs）', () => {
  const a = make();
  const d = make();
  toRecovery(a, 'z');
  resolveHit(a, d, 'z', 0);
  assert.equal(d.action, A.idle);
  for (const id of ['x', 'c']) {
    const b = make();
    const e = make();
    toRecovery(b, id);
    resolveHit(b, e, id, 0);
    assert.equal(e.action, A.flinch);
    assert.equal(e.actionLengthMs, BATTLE.flinchMs[ATTACKS[id].flinchLevel]);
  }
});

test('すでに怯み中なら残りと新しい長さの長い方になる', () => {
  const a = make();
  const d = make();
  setAction(d, A.flinch, BATTLE.flinchMs[2], null);
  d.actionMs = 100;
  toRecovery(a, 'x');
  resolveHit(a, d, 'x', 0);
  assert.equal(d.actionLengthMs, BATTLE.flinchMs[2] - 100);
  assert.equal(d.actionMs, 0);
});

test('X の出の途中に X を受けると出が止まる', () => {
  const a = make();
  const d = make();
  toRecovery(a, 'x');
  toStartup(d, 'x');
  resolveHit(a, d, 'x', 0);
  assert.equal(d.action, A.flinch);
});

test('C の出の途中に X を受けても止まらず、C を受けると止まる', () => {
  const a = make();
  const d = make();
  toRecovery(a, 'x');
  toStartup(d, 'c');
  const hp = d.hp;
  resolveHit(a, d, 'x', 0);
  assert.equal(d.action, A.startup);
  assert.equal(d.attack, 'c');
  assert.ok(d.hp < hp);

  const b = make();
  const e = make();
  toRecovery(b, 'c');
  toStartup(e, 'c');
  resolveHit(b, e, 'c', 0);
  assert.equal(e.action, A.flinch);
});

test('息切れ中の相手には X・C がヒットになり、怯みは付かず息切れのまま', () => {
  for (const id of ['x', 'c']) {
    const a = make();
    const d = make();
    setAction(d, A.winded, BATTLE.windedMs, null);
    d.actionMs = 300;
    toRecovery(a, id);
    const r = resolveHit(a, d, id, 0);
    assert.equal(r.kind, 'hit');
    assert.ok(d.hp < d.stats.maxHp);
    assert.equal(d.action, A.winded);
    assert.equal(d.actionLengthMs, BATTLE.windedMs);
    assert.equal(d.actionMs, 300);
  }
});

test('HP が 0 になるとダウンする', () => {
  const a = make();
  const d = make({ hp: 1 });
  toRecovery(a, 'z');
  resolveHit(a, d, 'z', 0);
  assert.equal(d.hp, 0);
  assert.equal(d.action, A.down);
});

test('ヒットの struck が入る', () => {
  const a = make();
  const d = make();
  toRecovery(a, 'x');
  resolveHit(a, d, 'x', 1234);
  assert.deepEqual(d.struck, { kind: 'hit', attack: 'x', atMs: 1234 });
});
