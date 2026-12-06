/** 責務: 届くかと当たる瞬間の解決・ダメージの計算（js/rules/battleHit.js）のヒット・ガード・のけぞり・よろけ・ダウンを確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { FIGHTER_ACTIONS as A, PUNCH_KINDS as K, createFighter, setAction } from '../js/rules/fighter.js';
import { playerStats } from '../js/rules/fighterStats.js';
import { bodyGap } from '../js/rules/battleStage.js';
import { inReach, resolveHit } from '../js/rules/battleHit.js';
import { BATTLE, PUNCH } from '../js/tuning.js';

/** 体の幅の半分（ドット）。 */
const HW = BATTLE.bodyHalfWidth;

/**
 * テスト用に、体と体の間が gap になる二人（左が攻撃する側、右が受ける側）を作る。
 * @param {number} gap 体と体の間（ドット）
 * @param {Object} [attackerStats] 攻撃した側の stats の上書き
 * @param {number} [defenderHp] 受けた側の HP
 * @returns {{ a: import('../js/rules/fighter.js').Fighter, d: import('../js/rules/fighter.js').Fighter }} 二人
 */
function pair(gap, attackerStats = {}, defenderHp) {
  const a = createFighter({ stats: { ...playerStats(), ...attackerStats } }, 100, 1);
  const d = createFighter({ stats: playerStats(), hp: defenderHp }, 100 + gap + 2 * HW, -1);
  setAction(a, A.recovery, PUNCH[K.jab].recoveryMs);
  return { a, d };
}

/** ジャブも届く（体がぶつかった）間。 */
const NEAR = 0;

test('inReach は bodyGap がちょうど reach で真、少し遠いと偽', () => {
  for (const kind of [K.jab, K.straight]) {
    const { a, d } = pair(PUNCH[kind].reach);
    assert.equal(bodyGap(a, d), PUNCH[kind].reach);
    assert.equal(inReach(a, d, kind), true);
    d.x += 0.01;
    assert.equal(inReach(a, d, kind), false);
  }
});

test('ジャブの届かずストレートの届く距離では、ジャブは偽・ストレートは真', () => {
  const { a, d } = pair(PUNCH[K.straight].reach);
  assert.equal(inReach(a, d, K.jab), false);
  assert.equal(inReach(a, d, K.straight), true);
});

test('inReach は左右を入れ替えても同じで、二人を書き換えない', () => {
  const { a, d } = pair(PUNCH[K.jab].reach);
  const before = JSON.stringify([a, d]);
  assert.equal(inReach(a, d, K.jab), true);
  assert.equal(inReach(d, a, K.jab), true);
  assert.equal(JSON.stringify([a, d]), before);
  d.x += 1;
  assert.equal(inReach(a, d, K.jab), inReach(d, a, K.jab));
});

test('届く距離の外は miss で、HP・動き・struck が変わらない', () => {
  const { a, d } = pair(PUNCH[K.straight].reach + 1);
  const before = JSON.stringify(d);
  const r = resolveHit(a, d, K.straight, 500);
  assert.deepEqual(r, { kind: 'miss', hpDamage: 0 });
  assert.equal(JSON.stringify(d), before);
  assert.equal(d.struck, null);
});

test('ジャブの届かない距離でもストレートは当たる', () => {
  const { a, d } = pair(PUNCH[K.straight].reach);
  assert.equal(resolveHit(a, d, K.jab, 0).kind, 'miss');
  assert.equal(resolveHit(a, d, K.straight, 0).kind, 'hit');
});

test('ダメージは damage × power の四捨五入で、パンチの種類ごとに変わる（power を変えて確かめる）', () => {
  for (const kind of [K.jab, K.straight]) {
    for (const power of [0.8, 1, 1.25]) {
      const { a, d } = pair(NEAR, { power });
      const r = resolveHit(a, d, kind, 0);
      const expected = Math.max(BATTLE.minDamage, Math.round(PUNCH[kind].damage * power));
      assert.equal(r.kind, 'hit');
      assert.equal(r.hpDamage, expected);
      assert.equal(d.hp, d.stats.maxHp - expected);
    }
  }
});

test('ダメージは minDamage を下限にする', () => {
  const { a, d } = pair(NEAR, { power: 0.001 });
  resolveHit(a, d, K.jab, 0);
  assert.equal(d.hp, d.stats.maxHp - BATTLE.minDamage);
});

test('ヒットでのけぞる（長さは flinchMs）。出の途中ならそのパンチは消える', () => {
  for (const action of [A.idle, A.walk, A.extend, A.recovery]) {
    const { a, d } = pair(NEAR);
    if (action === A.extend || action === A.recovery) {
      d.punch = K.jab;
      setAction(d, action, 100);
    } else if (action === A.walk) {
      setAction(d, action, null);
    }
    resolveHit(a, d, K.jab, 0);
    assert.equal(d.action, A.flinch);
    assert.equal(d.actionLengthMs, BATTLE.flinchMs);
    assert.equal(d.actionMs, 0);
    assert.equal(d.punch, null);
  }
});

test('振りかぶり中に受けるとよろけ（長さ staggerMs・ダメージ倍・punch が null）', () => {
  for (const power of [0.8, 1, 1.25]) {
    const { a, d } = pair(NEAR, { power });
    d.punch = K.straight;
    setAction(d, A.windup, PUNCH[K.straight].windupMs);
    const r = resolveHit(a, d, K.jab, 0);
    // punchDamage と同じ式（丸めの位置を含む）で期待値を作る
    const expected = Math.max(
      BATTLE.minDamage,
      Math.round(PUNCH[K.jab].damage * power * BATTLE.staggerDamageRatio),
    );
    assert.equal(r.kind, 'hit');
    assert.equal(r.hpDamage, expected);
    assert.equal(d.hp, d.stats.maxHp - expected);
    assert.equal(d.action, A.stagger);
    assert.equal(d.actionLengthMs, BATTLE.staggerMs);
    assert.equal(d.actionMs, 0);
    assert.equal(d.punch, null);
  }
});

test('のけぞり・よろけ中のヒットは HP が減り、動きはそのままで長さは残りと flinchMs の長い方', () => {
  for (const action of [A.flinch, A.stagger]) {
    const { a, d } = pair(NEAR);
    setAction(d, action, BATTLE.staggerMs);
    d.actionMs = 100;
    const r = resolveHit(a, d, K.jab, 0);
    assert.equal(r.kind, 'hit');
    assert.equal(r.hpDamage, Math.max(BATTLE.minDamage, Math.round(PUNCH[K.jab].damage * a.stats.power)));
    assert.equal(d.action, action);
    assert.equal(d.actionLengthMs, Math.max(BATTLE.staggerMs - 100, BATTLE.flinchMs));
    assert.equal(d.actionMs, 0);

    const e = pair(NEAR).d;
    const b = pair(NEAR).a;
    setAction(e, action, BATTLE.flinchMs);
    e.actionMs = BATTLE.flinchMs - 10;
    resolveHit(b, e, K.jab, 0);
    assert.equal(e.action, action);
    assert.equal(e.actionLengthMs, BATTLE.flinchMs);
  }
});

test('HP が 0 になるとダウンする', () => {
  const { a, d } = pair(NEAR, {}, 1);
  resolveHit(a, d, K.jab, 0);
  assert.equal(d.hp, 0);
  assert.equal(d.action, A.down);
});

test('後ろを押して idle・walk ならガード（HP は減らず guardMs の硬直・struck が guard）', () => {
  for (const action of [A.idle, A.walk]) {
    const { a, d } = pair(NEAR);
    if (action === A.walk) setAction(d, action, null);
    d.holdingBack = true;
    const r = resolveHit(a, d, K.straight, 700);
    assert.deepEqual(r, { kind: 'guard', hpDamage: 0 });
    assert.equal(d.hp, d.stats.maxHp);
    assert.equal(d.action, A.guard);
    assert.equal(d.actionLengthMs, BATTLE.guardMs);
    assert.equal(d.actionMs, 0);
    assert.deepEqual(d.struck, { kind: 'guard', atMs: 700 });
  }
});

test('後ろを押していなければヒットする', () => {
  const { a, d } = pair(NEAR);
  d.holdingBack = false;
  assert.equal(resolveHit(a, d, K.jab, 0).kind, 'hit');
});

test('ガードの硬直中は後ろを押していなくてもガードで、長さは残りと guardMs の長い方', () => {
  const { a, d } = pair(NEAR);
  setAction(d, A.guard, BATTLE.guardMs * 3);
  d.actionMs = 100;
  d.holdingBack = false;
  const r = resolveHit(a, d, K.jab, 0);
  assert.equal(r.kind, 'guard');
  assert.equal(d.hp, d.stats.maxHp);
  assert.equal(d.actionLengthMs, BATTLE.guardMs * 3 - 100);
  assert.equal(d.actionMs, 0);

  const { a: b, d: e } = pair(NEAR);
  setAction(e, A.guard, BATTLE.guardMs);
  e.actionMs = BATTLE.guardMs - 10;
  resolveHit(b, e, K.jab, 0);
  assert.equal(e.actionLengthMs, BATTLE.guardMs);
});

test('パンチの間・のけぞり・よろけの間は holdingBack が真でもヒットする', () => {
  for (const action of [A.windup, A.extend, A.recovery, A.flinch, A.stagger]) {
    const { a, d } = pair(NEAR);
    setAction(d, action, 1000);
    d.holdingBack = true;
    const r = resolveHit(a, d, K.jab, 0);
    assert.equal(r.kind, 'hit', action);
    assert.ok(d.hp < d.stats.maxHp);
  }
});

test('ヒットの struck が { kind, atMs } で入る', () => {
  const { a, d } = pair(NEAR);
  resolveHit(a, d, K.jab, 1234);
  assert.deepEqual(d.struck, { kind: 'hit', atMs: 1234 });
});

test('攻撃した側の状態は変わらない', () => {
  const { a, d } = pair(NEAR);
  const before = JSON.stringify(a);
  resolveHit(a, d, K.straight, 0);
  assert.equal(JSON.stringify(a), before);
});
