/** 責務: NPC が相手について知ること（js/rules/npcSight.js）の見た目・反応の遅れ・見間違い・読み・届く帯を確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SEEN_LOOKS, REACH_BANDS, seenLookOf, createNpcSight, watchOpponent, perceiveOpponent, reachBand, readStrength,
} from '../js/rules/npcSight.js';
import { createFighter, setAction, FIGHTER_ACTIONS, PUNCH_KINDS } from '../js/rules/fighter.js';
import { inReach } from '../js/rules/battleHit.js';
import { createRng } from '../js/rules/rng.js';
import { NPC_MIND, PUNCH, BATTLE } from '../js/tuning.js';

/** 刻み（ミリ秒）。 */
const STEP = BATTLE.simStepMs;
/** 反応の遅れ（ミリ秒。テスト用に刻みの整数倍）。 */
const REACTION = STEP * 6;

/**
 * 戦う人を作る。
 * @param {number} x 足元の x
 * @param {number} facing 向き
 * @returns {import('../js/rules/fighter.js').Fighter} 立っている人
 */
function person(x, facing) {
  return createFighter({ stats: { maxHp: 100 }, hp: 100 }, x, facing);
}

/**
 * 動きを替えた人を作る。
 * @param {string} action 動き
 * @param {string|null} punch パンチの種類
 * @returns {import('../js/rules/fighter.js').Fighter} 人
 */
function acting(action, punch = null) {
  const f = person(100, 1);
  setAction(f, action, 100);
  f.punch = punch;
  return f;
}

/**
 * 乱数を引いた回数を数える rng を作る。
 * @param {number} seed 種
 * @returns {{ draws: number, next: function(): number }} 引いた回数 draws を持つ rng
 */
function countingRng(seed) {
  const rng = createRng(seed);
  const c = { draws: 0, next() { c.draws++; return rng.next(); } };
  return c;
}

test('seenLookOf: 動きごとの見た目', () => {
  assert.equal(seenLookOf(acting(FIGHTER_ACTIONS.idle), null), SEEN_LOOKS.idle);
  assert.equal(seenLookOf(acting(FIGHTER_ACTIONS.windup, PUNCH_KINDS.straight), null), SEEN_LOOKS.windup);
  assert.equal(seenLookOf(acting(FIGHTER_ACTIONS.extend, PUNCH_KINDS.jab), null), SEEN_LOOKS.jab);
  assert.equal(seenLookOf(acting(FIGHTER_ACTIONS.extend, PUNCH_KINDS.straight), null), SEEN_LOOKS.straight);
  assert.equal(seenLookOf(acting(FIGHTER_ACTIONS.recovery, PUNCH_KINDS.jab), null), SEEN_LOOKS.recovery);
  assert.equal(seenLookOf(acting(FIGHTER_ACTIONS.flinch), null), SEEN_LOOKS.flinch);
  assert.equal(seenLookOf(acting(FIGHTER_ACTIONS.stagger), null), SEEN_LOOKS.stagger);
  assert.equal(seenLookOf(acting(FIGHTER_ACTIONS.guard), null), SEEN_LOOKS.guard);
  assert.equal(seenLookOf(acting(FIGHTER_ACTIONS.down), null), SEEN_LOOKS.down);
  assert.throws(() => seenLookOf({ action: 'unknown', x: 0, facing: 1 }, null));
});

test('seenLookOf: 歩きは位置の動きの向きで forward・back、動かない・lastX が null は idle', () => {
  for (const facing of [1, -1]) {
    const f = person(100, facing);
    f.action = FIGHTER_ACTIONS.walk;
    assert.equal(seenLookOf(f, 100 - facing), SEEN_LOOKS.forward);
    assert.equal(seenLookOf(f, 100 + facing), SEEN_LOOKS.back);
    assert.equal(seenLookOf(f, 100), SEEN_LOOKS.idle);
    assert.equal(seenLookOf(f, null), SEEN_LOOKS.idle);
  }
});

test('seenLookOf: 見てはいけない項目を変えても見た目は変わらない', () => {
  const a = acting(FIGHTER_ACTIONS.windup, PUNCH_KINDS.straight);
  const b = acting(FIGHTER_ACTIONS.windup, PUNCH_KINDS.straight);
  b.holdingBack = true;
  b.actionMs = 77;
  b.actionLengthMs = 999;
  b.stats = { maxHp: 1 };
  b.hp = 1;
  b.walked = 50;
  b.struck = { kind: 'hit', atMs: 1 };
  assert.equal(seenLookOf(a, 100), seenLookOf(b, 100));
});

test('反応の遅れ: 受け取るのは reactionMs 以前の最も新しい記録（それより前はいちばん古い記録）', () => {
  const sight = createNpcSight(REACTION);
  const rng = createRng(1);
  const opp = person(100, 1);
  const self = person(0, 1);
  for (let i = 0; i < 20; i++) {
    const now = i * STEP;
    opp.x = 100 + i;
    opp.action = i < 10 ? FIGHTER_ACTIONS.idle : FIGHTER_ACTIONS.recovery;
    watchOpponent(sight, opp, now);
    perceiveOpponent(sight, self, now, rng, 0);
    const idx = Math.max(0, i - REACTION / STEP);
    assert.equal(sight.body.x, 100 + idx, `i=${i}`);
    assert.equal(sight.trueLook, idx < 10 ? SEEN_LOOKS.idle : SEEN_LOOKS.recovery);
    assert.equal(sight.look, sight.trueLook);
  }
});

test('反応の遅れ: 環状の記録が一周しても受け取りが進む', () => {
  const sight = createNpcSight(REACTION);
  const rng = createRng(1);
  const opp = person(0, 1);
  const self = person(0, 1);
  const total = NPC_MIND.seenSlots * 3;
  for (let i = 0; i < total; i++) {
    const now = i * STEP;
    opp.x = i;
    watchOpponent(sight, opp, now);
    perceiveOpponent(sight, self, now, rng, 0);
    assert.equal(sight.body.x, Math.max(0, i - REACTION / STEP));
  }
  assert.equal(sight.seenAtMs.length, NPC_MIND.seenSlots);
});

test('見間違い: misreadChance 0 は本当の見た目、1 は表のとおり', () => {
  const cases = [
    [FIGHTER_ACTIONS.walk, SEEN_LOOKS.forward, SEEN_LOOKS.windup],
    [FIGHTER_ACTIONS.windup, SEEN_LOOKS.windup, SEEN_LOOKS.idle],
    [FIGHTER_ACTIONS.recovery, SEEN_LOOKS.recovery, SEEN_LOOKS.idle],
  ];
  for (const [action, truth, misread] of cases) {
    for (const [chance, expected] of [[0, truth], [1, misread]]) {
      const sight = createNpcSight(0);
      const rng = createRng(3);
      const opp = person(100, 1);
      const self = person(0, 1);
      watchOpponent(sight, opp, 0);
      perceiveOpponent(sight, self, 0, rng, chance);
      opp.action = action;
      opp.x = 101;
      watchOpponent(sight, opp, STEP);
      perceiveOpponent(sight, self, STEP, rng, chance);
      assert.equal(sight.changed, true);
      assert.equal(sight.trueLook, truth);
      assert.equal(sight.look, expected, `${action} chance=${chance}`);
    }
  }
});

test('見間違い: 見間違いは次に移るまで続き、移らない刻みは changed が偽', () => {
  const sight = createNpcSight(0);
  const rng = createRng(3);
  const opp = person(100, 1);
  const self = person(0, 1);
  opp.action = FIGHTER_ACTIONS.windup;
  watchOpponent(sight, opp, 0);
  perceiveOpponent(sight, self, 0, rng, 1);
  assert.equal(sight.look, SEEN_LOOKS.idle);
  watchOpponent(sight, opp, STEP);
  perceiveOpponent(sight, self, STEP, rng, 1);
  assert.equal(sight.changed, false);
  assert.equal(sight.look, SEEN_LOOKS.idle);
});

test('見間違い: 乱数を引くのは表に行のある見た目に移ったときだけ', () => {
  const rng = countingRng(5);
  const sight = createNpcSight(0);
  const opp = person(100, 1);
  const self = person(0, 1);
  watchOpponent(sight, opp, 0);
  perceiveOpponent(sight, self, 0, rng, 0.5);
  assert.equal(rng.draws, 0);
  // 表に行の無い見た目へ移る（ガード）
  opp.action = FIGHTER_ACTIONS.guard;
  watchOpponent(sight, opp, STEP);
  perceiveOpponent(sight, self, STEP, rng, 0.5);
  assert.equal(rng.draws, 0);
  // 移らない
  watchOpponent(sight, opp, STEP * 2);
  perceiveOpponent(sight, self, STEP * 2, rng, 0.5);
  assert.equal(rng.draws, 0);
  // 表に行のある見た目へ移る
  opp.action = FIGHTER_ACTIONS.windup;
  watchOpponent(sight, opp, STEP * 3);
  perceiveOpponent(sight, self, STEP * 3, rng, 0.5);
  assert.equal(rng.draws, 1);
});

/**
 * 相手がパンチを1回出すところ（振りかぶり → 出 → 戻り → 立ち）を見せる。
 * @param {import('../js/rules/npcSight.js').NpcSight} sight 見え方
 * @param {import('../js/rules/fighter.js').Fighter} self 自分
 * @param {import('../js/rules/fighter.js').Fighter} opp 相手
 * @param {string} kind パンチの種類
 * @param {{ t: number }} clock 時計
 * @returns {void}
 */
function showPunch(sight, self, opp, kind, clock) {
  const rng = createRng(1);
  const seq = kind === PUNCH_KINDS.straight
    ? [[FIGHTER_ACTIONS.windup, kind], [FIGHTER_ACTIONS.extend, kind], [FIGHTER_ACTIONS.recovery, kind], [FIGHTER_ACTIONS.idle, null]]
    : [[FIGHTER_ACTIONS.extend, kind], [FIGHTER_ACTIONS.recovery, kind], [FIGHTER_ACTIONS.idle, null]];
  for (const [action, punch] of seq) {
    opp.action = action;
    opp.punch = punch;
    watchOpponent(sight, opp, clock.t);
    perceiveOpponent(sight, self, clock.t, rng, 0);
    clock.t += STEP;
  }
}

test('読み: 同じ帯のストレートを3回で正、2回では 0、違う帯では 0。続けると強くなり readCap で止まる', () => {
  const self = person(100 - (PUNCH.straight.reach + BATTLE.bodyHalfWidth * 2) + 1, 1);
  const opp = person(100, -1);
  opp.x = self.x + BATTLE.bodyHalfWidth * 2 + PUNCH.straight.reach;
  const sight = createNpcSight(0);
  const clock = { t: 0 };
  const band = reachBand(self, { x: opp.x });
  const kind = PUNCH_KINDS.straight;
  const strengths = [];
  for (let i = 0; i < NPC_MIND.readCap + 2; i++) {
    showPunch(sight, self, opp, kind, clock);
    strengths.push(readStrength(sight.punchRead, kind, band));
  }
  for (let i = 0; i < NPC_MIND.readAfterRepeats - 1; i++) assert.equal(strengths[i], 0);
  assert.ok(strengths[NPC_MIND.readAfterRepeats - 1] > 0);
  assert.ok(strengths[NPC_MIND.readCap - 1] > strengths[NPC_MIND.readAfterRepeats - 1]);
  assert.equal(strengths[NPC_MIND.readCap - 1], 1);
  assert.equal(strengths[strengths.length - 1], 1);
  assert.equal(sight.punchRead.count, NPC_MIND.readCap);
  const other = band === REACH_BANDS.jab ? REACH_BANDS.straight : REACH_BANDS.jab;
  assert.equal(readStrength(sight.punchRead, kind, other), 0);
  assert.equal(readStrength(sight.punchRead, PUNCH_KINDS.jab, band), 0);
});

test('読み: 違うことをされると1つずつ弱まり、readAfterRepeats 未満で 0', () => {
  const self = person(0, 1);
  const opp = person(self.x + BATTLE.bodyHalfWidth * 2 + PUNCH.jab.reach - 1, -1);
  const sight = createNpcSight(0);
  const clock = { t: 0 };
  for (let i = 0; i < NPC_MIND.readCap; i++) showPunch(sight, self, opp, PUNCH_KINDS.straight, clock);
  const band = sight.punchRead.band;
  let last = readStrength(sight.punchRead, PUNCH_KINDS.straight, band);
  assert.equal(last, 1);
  let reachedZero = false;
  for (let i = 0; i < NPC_MIND.readCap; i++) {
    showPunch(sight, self, opp, PUNCH_KINDS.jab, clock);
    const s = readStrength(sight.punchRead, PUNCH_KINDS.straight, band);
    assert.ok(s <= last);
    if (sight.punchRead.kind === PUNCH_KINDS.straight && sight.punchRead.count < NPC_MIND.readAfterRepeats) {
      assert.equal(s, 0);
      reachedZero = true;
    }
    last = s;
  }
  assert.ok(reachedZero);
});

test('読み: 歩きはパンチの読みを変えず、moveRead に帯なしで覚える', () => {
  const self = person(0, 1);
  const opp = person(self.x + BATTLE.bodyHalfWidth * 2 + PUNCH.jab.reach - 1, -1);
  const sight = createNpcSight(0);
  const clock = { t: 0 };
  const rng = createRng(1);
  for (let i = 0; i < NPC_MIND.readAfterRepeats; i++) showPunch(sight, self, opp, PUNCH_KINDS.straight, clock);
  const count = sight.punchRead.count;
  // 前へ歩く（facing -1 なので x が減る）と立ちをくり返す
  for (let i = 0; i < NPC_MIND.readAfterRepeats; i++) {
    opp.action = FIGHTER_ACTIONS.walk;
    opp.x -= 1;
    watchOpponent(sight, opp, clock.t);
    perceiveOpponent(sight, self, clock.t, rng, 0);
    clock.t += STEP;
    opp.action = FIGHTER_ACTIONS.idle;
    watchOpponent(sight, opp, clock.t);
    perceiveOpponent(sight, self, clock.t, rng, 0);
    clock.t += STEP;
  }
  assert.equal(sight.punchRead.count, count);
  assert.ok(readStrength(sight.moveRead, SEEN_LOOKS.forward) > 0);
  assert.equal(readStrength(sight.moveRead, SEEN_LOOKS.back), 0);
  // 後ろへ歩く（facing -1 なので x が増える）と立ちをくり返しても、パンチの読みは変わらない
  const punchRead = { ...sight.punchRead };
  for (let i = 0; i < NPC_MIND.readAfterRepeats; i++) {
    opp.action = FIGHTER_ACTIONS.walk;
    opp.x += 1;
    watchOpponent(sight, opp, clock.t);
    perceiveOpponent(sight, self, clock.t, rng, 0);
    clock.t += STEP;
    opp.action = FIGHTER_ACTIONS.idle;
    watchOpponent(sight, opp, clock.t);
    perceiveOpponent(sight, self, clock.t, rng, 0);
    clock.t += STEP;
  }
  assert.deepEqual(sight.punchRead, punchRead);
  assert.equal(readStrength(sight.moveRead, SEEN_LOOKS.forward), 0);
});

test('読み: 振りかぶりを見落としても出でストレートを覚える', () => {
  const self = person(0, 1);
  const opp = person(self.x + BATTLE.bodyHalfWidth * 2 + PUNCH.straight.reach - 1, -1);
  const sight = createNpcSight(0);
  const rng = createRng(1);
  // 振りかぶりを見落とす（idle に見える）→ 出
  opp.action = FIGHTER_ACTIONS.windup;
  opp.punch = PUNCH_KINDS.straight;
  watchOpponent(sight, opp, 0);
  perceiveOpponent(sight, self, 0, rng, 1);
  assert.equal(sight.look, SEEN_LOOKS.idle);
  assert.equal(sight.punchRead.count, 0);
  opp.action = FIGHTER_ACTIONS.extend;
  watchOpponent(sight, opp, STEP);
  perceiveOpponent(sight, self, STEP, rng, 1);
  assert.equal(sight.punchRead.kind, PUNCH_KINDS.straight);
  assert.equal(sight.punchRead.count, 1);
});

test('reachBand: inReach と帯の境目で合う', () => {
  const self = person(0, 1);
  const edge = BATTLE.bodyHalfWidth * 2;
  for (const dx of [
    edge, edge + PUNCH.jab.reach - 0.01, edge + PUNCH.jab.reach, edge + PUNCH.jab.reach + 0.01,
    edge + PUNCH.straight.reach, edge + PUNCH.straight.reach + 0.01, 200,
  ]) {
    const body = { x: dx, facing: -1 };
    const band = reachBand(self, body);
    if (inReach(self, body, PUNCH_KINDS.jab)) assert.equal(band, REACH_BANDS.jab);
    else if (inReach(self, body, PUNCH_KINDS.straight)) assert.equal(band, REACH_BANDS.straight);
    else assert.equal(band, REACH_BANDS.out);
  }
  assert.equal(reachBand(self, { x: edge + PUNCH.jab.reach, facing: -1 }), REACH_BANDS.jab);
  assert.equal(reachBand(self, { x: edge + PUNCH.straight.reach + 0.01, facing: -1 }), REACH_BANDS.out);
});
