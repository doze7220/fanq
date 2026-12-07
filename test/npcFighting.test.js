/** 責務: NPC の戦い方（js/rules/npcFighting.js）の癖の幅・頭のよさの換算・頭の状態の作成・数値の関係を確かめる（手の選び方はタスク6で足す）。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { rollNpcStyle, npcMind, createNpcBrain } from '../js/rules/npcFighting.js';
import { createRng } from '../js/rules/rng.js';
import { NPC_STYLE, NPC_MIND, PUNCH, BATTLE } from '../js/tuning.js';

/**
 * rollNpcStyle が幅から引く項目名（NPC_STYLE の幅の鍵。引く順）。
 * @type {readonly string[]}
 */
const SPAN_KEYS = Object.freeze(['aggression', 'guarding', 'straightBias']);

test('rollNpcStyle はいくつもの種で NPC_STYLE の幅に収まり、smarts は全員同じ', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const style = rollNpcStyle(createRng(seed));
    for (const key of SPAN_KEYS) {
      const { min, max } = NPC_STYLE[key];
      assert.ok(style[key] >= min && style[key] < max, `${key} が幅の外 seed=${seed}`);
    }
    assert.equal(style.smarts, NPC_STYLE.smarts);
  }
});

test('rollNpcStyle は引く順どおりに3回だけ乱数を引き、同じ種なら同じ癖・違う種なら違う癖', () => {
  const rng = createRng(7);
  const probe = createRng(7);
  const style = rollNpcStyle(rng);
  for (const key of SPAN_KEYS) {
    const { min, max } = NPC_STYLE[key];
    assert.equal(style[key], probe.range(min, max));
  }
  assert.equal(rng.next(), probe.next(), '3回より多く引いていない');
  assert.deepEqual(rollNpcStyle(createRng(3)), rollNpcStyle(createRng(3)));
  assert.notDeepEqual(rollNpcStyle(createRng(3)), rollNpcStyle(createRng(4)));
});

test('npcMind は頭のよさが高いほど速く・間違えず・読んで返す', () => {
  const dull = npcMind(0);
  const sharp = npcMind(1);
  assert.ok(sharp.reactionMs < dull.reactionMs);
  assert.ok(sharp.thinkMs < dull.thinkMs);
  assert.ok(sharp.misreadChance < dull.misreadChance);
  assert.ok(sharp.hesitateChance < dull.hesitateChance);
  assert.ok(sharp.readSlipChance < dull.readSlipChance);
  assert.ok(sharp.readChance > dull.readChance);
  assert.ok(sharp.reactionMs >= NPC_MIND.reactionFloorMs);
  assert.equal(dull.reactionMs, NPC_MIND.reactionMs.dull);
  assert.ok(Math.abs(sharp.readChance - NPC_MIND.readChance.sharp) < 1e-9);
});

test('npcMind は範囲の外の頭のよさを 0〜1 に収める', () => {
  assert.deepEqual(npcMind(2), npcMind(1));
  assert.deepEqual(npcMind(-1), npcMind(0));
  const mid = npcMind(0.5);
  assert.equal(mid.reactionMs, (NPC_MIND.reactionMs.dull + NPC_MIND.reactionMs.sharp) / 2);
});

test('createNpcBrain は乱数を1回だけ引き、最初の考える間と空の企てを持つ', () => {
  const style = rollNpcStyle(createRng(5));
  const rng = createRng(11);
  const probe = createRng(11);
  const brain = createNpcBrain(style, rng);
  const r = probe.next();
  assert.equal(brain.untilThinkMs, npcMind(style.smarts).thinkMs * (1 + NPC_MIND.thinkJitter * (2 * r - 1)));
  assert.equal(rng.next(), probe.next(), '1回だけ引いている');
  assert.equal(brain.clockMs, 0);
  assert.equal(brain.lastBand, null);
  assert.equal(brain.planMove, 0);
  assert.equal(brain.intentAtMs, null);
  assert.equal(brain.intentPunch, null);
  assert.equal(brain.intentMove, null);
  assert.equal(brain.sight.reactionMs, brain.mind.reactionMs);
  assert.deepEqual(brain.mind, npcMind(style.smarts));
  assert.equal(brain.style, style);
  assert.equal(brain.rng, rng);
});

test('NPC_STYLE・NPC_MIND の数値の関係を守っている', () => {
  for (const key of SPAN_KEYS) {
    const { min, max } = NPC_STYLE[key];
    assert.ok(0 <= min && min <= max && max <= 1, key);
  }
  assert.ok(NPC_STYLE.smarts >= 0 && NPC_STYLE.smarts <= 1);
  assert.ok(NPC_STYLE.aggression.max * (1 + NPC_MIND.pressBonus) < 1);
  const m = NPC_MIND;
  assert.ok(m.reactionMs.dull >= m.reactionMs.sharp && m.reactionMs.sharp >= m.reactionFloorMs);
  assert.ok(m.thinkMs.dull >= m.thinkMs.sharp && m.thinkMs.sharp * (1 - m.thinkJitter) > 0);
  const probs = [m.misreadChance, m.hesitateChance, m.readChance, m.readSlipChance];
  for (const p of probs) assert.ok(p.dull >= 0 && p.dull <= 1 && p.sharp >= 0 && p.sharp <= 1);
  for (const v of [m.punchChance, m.stepInChance, m.retreatChance, m.guardChance, m.punishChance]) assert.ok(v >= 0 && v <= 1);
  assert.ok(m.misreadChance.dull >= m.misreadChance.sharp);
  assert.ok(m.hesitateChance.dull >= m.hesitateChance.sharp);
  assert.ok(m.readSlipChance.dull >= m.readSlipChance.sharp);
  assert.ok(m.readChance.dull <= m.readChance.sharp);
  assert.ok(1 <= m.readAfterRepeats && m.readAfterRepeats <= m.readCap);
  assert.ok(m.seenSlots * BATTLE.simStepMs > m.reactionMs.dull);
  assert.ok(m.guardHoldMs >= PUNCH.straight.windupMs + PUNCH.straight.extendMs - m.reactionMs.sharp);
  assert.ok(m.stepInMs >= ((PUNCH.straight.reach - PUNCH.jab.reach) / BATTLE.walkForwardSpeed) * 1000);
  assert.ok(m.wallNearDots > 0);
});
