/** 責務: NPC の戦い方（js/rules/npcFighting.js）の癖の幅・頭のよさの換算・頭の状態の作成・数値の関係と、手の選び方（反応の遅れ・見てよいものだけ・間合い・読み・壁際・再現性）を確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { rollNpcStyle, npcMind, createNpcBrain, npcBattleInput } from '../js/rules/npcFighting.js';
import { createRng } from '../js/rules/rng.js';
import { createFighter, setAction, FIGHTER_ACTIONS, PUNCH_KINDS } from '../js/rules/fighter.js';
import { standardStage, footRange } from '../js/rules/battleStage.js';
import { NPC_STYLE, NPC_MIND, PUNCH, BATTLE } from '../js/tuning.js';

/**
 * rollNpcStyle が幅から引く項目名（NPC_STYLE の幅の鍵。引く順）。
 * @type {readonly string[]}
 */
const SPAN_KEYS = Object.freeze(['aggression', 'guarding', 'straightBias']);

test('rollNpcStyle はいくつもの種で NPC_STYLE の幅に収まり、smarts は渡した値がそのまま入る', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const smarts = (seed % 11) / 10;
    const style = rollNpcStyle(createRng(seed), smarts);
    for (const key of SPAN_KEYS) {
      const { min, max } = NPC_STYLE[key];
      assert.ok(style[key] >= min && style[key] < max, `${key} が幅の外 seed=${seed}`);
    }
    assert.equal(style.smarts, smarts);
  }
});

test('rollNpcStyle は引く順どおりに3回だけ乱数を引き、同じ種なら同じ癖・違う種なら違う癖', () => {
  const rng = createRng(7);
  const probe = createRng(7);
  const style = rollNpcStyle(rng, 0.2);
  for (const key of SPAN_KEYS) {
    const { min, max } = NPC_STYLE[key];
    assert.equal(style[key], probe.range(min, max));
  }
  assert.equal(rng.next(), probe.next(), '3回より多く引いていない');
  assert.deepEqual(rollNpcStyle(createRng(3), 0.2), rollNpcStyle(createRng(3), 0.2));
  assert.notDeepEqual(rollNpcStyle(createRng(3), 0.2), rollNpcStyle(createRng(4), 0.2));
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
  const style = rollNpcStyle(createRng(5), 0.2);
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

/** 1刻み（ミリ秒）。 */
const DT = BATTLE.simStepMs;
/** 体の中心の間（ドット）で、ジャブが届く最も遠い距離。 */
const DX_JAB = 2 * BATTLE.bodyHalfWidth + PUNCH.jab.reach;
/** 体の中心の間（ドット）で、ストレートだけが届く距離（ストレートが届く最も遠い距離）。 */
const DX_STRAIGHT = 2 * BATTLE.bodyHalfWidth + PUNCH.straight.reach;
/** 体の中心の間（ドット）で、どちらも届かない距離。 */
const DX_OUT = DX_STRAIGHT + 6;
/** 相手のストレートをくり返す動きの1周（ミリ秒）の区切り：振りかぶり・出・戻り・立ち。 */
const ATTACK_CYCLE = Object.freeze([
  { action: FIGHTER_ACTIONS.windup, punch: PUNCH_KINDS.straight, ms: PUNCH.straight.windupMs },
  { action: FIGHTER_ACTIONS.extend, punch: PUNCH_KINDS.straight, ms: PUNCH.straight.extendMs },
  { action: FIGHTER_ACTIONS.recovery, punch: PUNCH_KINDS.straight, ms: PUNCH.straight.recoveryMs },
  { action: FIGHTER_ACTIONS.idle, punch: null, ms: 450 },
]);
/** 相手のジャブをくり返す動きの1周の区切り。 */
const JAB_CYCLE = Object.freeze([
  { action: FIGHTER_ACTIONS.extend, punch: PUNCH_KINDS.jab, ms: PUNCH.jab.extendMs },
  { action: FIGHTER_ACTIONS.recovery, punch: PUNCH_KINDS.jab, ms: PUNCH.jab.recoveryMs },
  { action: FIGHTER_ACTIONS.idle, punch: null, ms: 450 },
]);

/**
 * 戦う人を作る。
 * @param {number} x 足元の x
 * @param {number} facing 向き
 * @param {string} action 動き
 * @param {string|null} punch パンチの種類
 * @returns {import('../js/rules/fighter.js').Fighter} 戦う人
 */
function body(x, facing, action = FIGHTER_ACTIONS.idle, punch = null) {
  const f = createFighter({ stats: { maxHp: 100, power: 1 }, hp: 100 }, x, facing);
  if (action !== FIGHTER_ACTIONS.idle) setAction(f, action, 100);
  f.punch = punch;
  return f;
}

/**
 * 区切りの並びのうち、時刻 ms にいる区切りを返す（並びをくり返す）。
 * @param {readonly {action: string, punch: string|null, ms: number}[]} cycle 区切りの並び
 * @param {number} ms 経過時間
 * @returns {{action: string, punch: string|null, ms: number}} 区切り
 */
function phaseAt(cycle, ms) {
  const total = cycle.reduce((a, c) => a + c.ms, 0);
  let t = ms % total;
  for (const c of cycle) {
    if (t < c.ms) return c;
    t -= c.ms;
  }
  return cycle[0];
}

/**
 * NPC の頭を steps 刻み回して、入力の並びを返す。自分は動かず、相手は frame(i) が刻みごとに返す。
 * @param {Object} o 設定
 * @param {object} o.style 癖と頭のよさ
 * @param {number} o.seed 種
 * @param {number} o.steps 刻みの数
 * @param {import('../js/rules/battleStage.js').BattleStage} [o.stage] 舞台（省略は standardStage）
 * @param {function(number): { self: object, opponent: object }} o.frame 刻み i（0 から）の二人
 * @returns {import('../js/rules/fighter.js').BattleInput[]} 入力の並び
 */
function drive({ style, seed, steps, stage = standardStage(), frame }) {
  const brain = createNpcBrain(style, createRng(seed));
  const out = [];
  for (let i = 0; i < steps; i++) {
    const { self, opponent } = frame(i);
    out.push(npcBattleInput(brain, self, opponent, stage, DT));
  }
  return out;
}

/**
 * 癖を作る。
 * @param {number} aggression 攻めっ気
 * @param {number} guarding ガードのしやすさ
 * @param {number} straightBias ストレートの好み
 * @param {number} smarts 頭のよさ
 * @returns {import('../js/rules/npcFighting.js').NpcStyle} 癖
 */
function style(aggression, guarding, straightBias, smarts) {
  return { aggression, guarding, straightBias, smarts };
}

/** 標準の舞台の足元の範囲の真ん中の自分の x。 */
const MID = (footRange(standardStage()).min + footRange(standardStage()).max) / 2;

test('npcBattleInput はいつも決まった形の入力を毎回新しいオブジェクトで返す', () => {
  const inputs = drive({
    style: style(0.6, 0.5, 0.5, 0.2), seed: 3, steps: 400,
    frame: (i) => {
      const p = phaseAt(ATTACK_CYCLE, i * DT);
      return { self: body(MID, 1), opponent: body(MID + DX_JAB, -1, p.action, p.punch) };
    },
  });
  for (const input of inputs) {
    assert.ok([-1, 0, 1].includes(input.move));
    assert.ok(input.punch === null || input.punch === PUNCH_KINDS.jab || input.punch === PUNCH_KINDS.straight);
  }
  assert.equal(new Set(inputs).size, inputs.length);
});

test('反応の遅れ：相手の変化は reactionMs たつまで入力に出ない', () => {
  const T = 500;
  const st = style(0.5, 1, 0.5, 0.2);
  const reaction = npcMind(st.smarts).reactionMs;
  const still = () => ({ self: body(MID, 1), opponent: body(MID + DX_STRAIGHT, -1) });
  const attack = (i) => (i * DT >= T
    ? { self: body(MID, 1), opponent: body(MID + DX_STRAIGHT, -1, FIGHTER_ACTIONS.windup, PUNCH_KINDS.straight) }
    : still());
  let guardSeeds = 0;
  for (let seed = 1; seed <= 80; seed++) {
    const a = drive({ style: st, seed, steps: 300, frame: still });
    const b = drive({ style: st, seed, steps: 300, frame: attack });
    for (let i = 0; i < 300; i++) {
      if ((i + 1) * DT < T + reaction) assert.deepEqual(b[i], a[i], `seed=${seed} i=${i}`);
    }
    if (b.some((x, i) => x.move === -1 && a[i].move !== -1)) guardSeeds++;
  }
  assert.ok(guardSeeds > 0, '振りかぶりを見て下がる・ガードする種がある');
});

test('反応の遅れ：最初に違いが出る時刻は頭のよさが高いほど早く、反応の下限より前ではない', () => {
  const T = 500;
  /**
   * 振りかぶりを始めた並びと立ち続けた並びで、入力が最初に違う時刻の、いくつもの種での最小を求める。
   * @param {number} smarts 頭のよさ
   * @returns {number} 時刻（ミリ秒。違いが無ければ Infinity）
   */
  function earliest(smarts) {
    const st = style(0.5, 1, 0.5, smarts);
    let best = Infinity;
    for (let seed = 1; seed <= 150; seed++) {
      const a = drive({ style: st, seed, steps: 300, frame: () => ({ self: body(MID, 1), opponent: body(MID + DX_STRAIGHT, -1) }) });
      const b = drive({
        style: st, seed, steps: 300,
        frame: (i) => ({
          self: body(MID, 1),
          opponent: i * DT >= T ? body(MID + DX_STRAIGHT, -1, FIGHTER_ACTIONS.windup, PUNCH_KINDS.straight) : body(MID + DX_STRAIGHT, -1),
        }),
      });
      for (let i = 0; i < 300; i++) {
        if (a[i].move !== b[i].move || a[i].punch !== b[i].punch) {
          best = Math.min(best, (i + 1) * DT);
          break;
        }
      }
    }
    return best;
  }
  const dull = earliest(0);
  const sharp = earliest(1);
  assert.ok(sharp <= dull);
  assert.ok(sharp >= T + NPC_MIND.reactionFloorMs);
});

test('見てよいものだけを見る：相手の holdingBack・動きの長さ・ステータスを変えても入力は同じ', () => {
  const st = style(0.6, 0.5, 0.5, 0.2);
  /**
   * 相手の見えない項目を変えるかどうかで、同じ動きの並びを作る。
   * @param {boolean} vary 見えない項目を変えるか
   * @returns {function(number): { self: object, opponent: object }} 刻みごとの二人
   */
  const make = (vary) => (i) => {
    const p = phaseAt(ATTACK_CYCLE, i * DT);
    const opponent = body(MID + DX_JAB, -1, p.action, p.punch);
    if (vary) {
      opponent.holdingBack = true;
      opponent.actionLengthMs = 99999;
      opponent.actionMs = 7;
      opponent.stats = { maxHp: 5, power: 3 };
      opponent.hp = 1;
    }
    return { self: body(MID, 1), opponent };
  };
  for (let seed = 1; seed <= 20; seed++) {
    assert.deepEqual(
      drive({ style: st, seed, steps: 600, frame: make(true) }),
      drive({ style: st, seed, steps: 600, frame: make(false) }),
    );
  }
});

test('間合い：どちらも届かない距離ではパンチを出さず、ストレートだけが届く距離ではジャブを出さない', () => {
  let straightCount = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const st = style(0.2 + (seed % 5) * 0.1, 0.1 + (seed % 4) * 0.1, (seed % 3) * 0.25, 0.2);
    const frameAt = (dx) => (i) => {
      const p = phaseAt(ATTACK_CYCLE, i * DT);
      return { self: body(MID, 1), opponent: body(MID + dx, -1, p.action, p.punch) };
    };
    for (const input of drive({ style: st, seed, steps: 800, frame: frameAt(DX_OUT) })) assert.equal(input.punch, null);
    for (const input of drive({ style: st, seed, steps: 800, frame: frameAt(DX_STRAIGHT) })) {
      assert.notEqual(input.punch, PUNCH_KINDS.jab);
      if (input.punch === PUNCH_KINDS.straight) straightCount++;
    }
  }
  assert.ok(straightCount > 0, 'ストレートだけが届く距離ではストレートを出す');
});

test('読み：同じやり方を3回見ると先回りのジャブが増え、違うことを見せると減っていく', () => {
  const st = style(0, 0, 0, 1);
  const showMs = (cycle) => cycle.reduce((a, c) => a + c.ms, 0);
  /**
   * 相手が cycle を times 回見せ、そのあと立ち続けたとき、立っている間に NPC が出したジャブの数（いくつもの種の合計）。
   * @param {readonly object[]} firstCycle 先に見せる動きの並び
   * @param {number} firstTimes 先に見せる回数
   * @param {readonly object[]} nextCycle 次に見せる動きの並び
   * @param {number} nextTimes 次に見せる回数
   * @returns {number} ジャブの数
   */
  function jabsAfter(firstCycle, firstTimes, nextCycle, nextTimes) {
    const showEnd = showMs(firstCycle) * firstTimes + showMs(nextCycle) * nextTimes;
    const countFrom = showEnd + 400;
    const total = countFrom + 3000;
    let jabs = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const inputs = drive({
        style: st, seed, steps: total / DT,
        frame: (i) => {
          const ms = i * DT;
          let p = { action: FIGHTER_ACTIONS.idle, punch: null };
          if (ms < showMs(firstCycle) * firstTimes) p = phaseAt(firstCycle, ms);
          else if (ms < showEnd) p = phaseAt(nextCycle, ms - showMs(firstCycle) * firstTimes);
          return { self: body(MID, 1), opponent: body(MID + DX_JAB, -1, p.action, p.punch) };
        },
      });
      for (let i = 0; i < inputs.length; i++) {
        if (i * DT >= countFrom && inputs[i].punch === PUNCH_KINDS.jab) jabs++;
      }
    }
    return jabs;
  }
  const once = jabsAfter(ATTACK_CYCLE, 1, ATTACK_CYCLE, 0);
  const thrice = jabsAfter(ATTACK_CYCLE, 3, ATTACK_CYCLE, 0);
  assert.ok(thrice > once, `3回 ${thrice} 回 > 1回 ${once}`);
  const counts = [];
  for (let k = 0; k <= NPC_MIND.readCap - 1; k++) counts.push(jabsAfter(ATTACK_CYCLE, NPC_MIND.readCap, JAB_CYCLE, k));
  for (let k = 1; k < counts.length; k++) assert.ok(counts[k] <= counts[k - 1], `違うことを ${k} 回見せたあと ${counts[k]} 回 <= ${counts[k - 1]}`);
  assert.ok(counts[counts.length - 1] < counts[0]);
});

/**
 * 壁の話の入力の並びを回す。
 * @param {number} selfX 自分の x
 * @param {number} facing 自分の向き
 * @param {number} opponentDx 相手の x − 自分の x の大きさ（相手は自分の向きの先）
 * @param {number} seed 種
 * @param {object} st 癖
 * @param {readonly object[]|null} cycle 相手の動きの並び（null なら立ち続ける）
 * @param {number} [steps] 刻みの数
 * @returns {import('../js/rules/fighter.js').BattleInput[]} 入力の並び
 */
function wallRun(selfX, facing, opponentDx, seed, st, cycle, steps = 1500) {
  return drive({
    style: st, seed, steps,
    frame: (i) => {
      const p = cycle ? phaseAt(cycle, i * DT) : { action: FIGHTER_ACTIONS.idle, punch: null };
      return { self: body(selfX, facing), opponent: body(selfX + facing * opponentDx, -facing, p.action, p.punch) };
    },
  });
}

test('壁際：後ろが壁に近い相手には前へ出やすい', () => {
  const range = footRange(standardStage());
  const st = style(0.6, 0.1, 0.5, 0.2);
  let atWall = 0;
  let inMiddle = 0;
  for (let seed = 1; seed <= 60; seed++) {
    atWall += wallRun(range.max - DX_OUT, 1, DX_OUT, seed, st, null).filter((x) => x.move === 1).length;
    inMiddle += wallRun(MID, 1, DX_OUT, seed, st, null).filter((x) => x.move === 1).length;
  }
  assert.ok(atWall > inMiddle, `壁 ${atWall} > 真ん中 ${inMiddle}`);
});

test('壁際：自分が壁を背負って相手がストレートをくり返しても、後ろへ歩き続けない', () => {
  const range = footRange(standardStage());
  const st = style(0.3, 0.5, 0.5, 0.2);
  /**
   * move −1 の刻みの数と、続けて move −1 になる最長の長さを求める。
   * @param {import('../js/rules/fighter.js').BattleInput[]} inputs 入力の並び
   * @returns {{ backSteps: number, longest: number, others: number }} 集計
   */
  function tally(inputs) {
    let backSteps = 0;
    let longest = 0;
    let run = 0;
    for (const x of inputs) {
      if (x.move === -1) { backSteps++; run++; longest = Math.max(longest, run); } else run = 0;
    }
    return { backSteps, longest, others: inputs.length - backSteps };
  }
  const wall = { backSteps: 0, longest: 0, others: 0 };
  const middle = { backSteps: 0, longest: 0, others: 0 };
  for (let seed = 1; seed <= 60; seed++) {
    const w = tally(wallRun(range.min, 1, DX_STRAIGHT, seed, st, ATTACK_CYCLE));
    const m = tally(wallRun(MID, 1, DX_STRAIGHT, seed, st, ATTACK_CYCLE));
    for (const key of Object.keys(wall)) { wall[key] += w[key]; middle[key] += m[key]; }
  }
  assert.ok(wall.backSteps < middle.backSteps, `刻み ${wall.backSteps} < ${middle.backSteps}`);
  assert.ok(wall.longest < middle.longest, `最長 ${wall.longest} < ${middle.longest}`);
  assert.ok(wall.others > 0);
});

test('左右を入れ替えた舞台（右に立つ形）でも、同じ種なら同じ入力の並び', () => {
  const range = footRange(standardStage());
  const st = style(0.4, 0.4, 0.5, 0.2);
  for (const cycle of [ATTACK_CYCLE, JAB_CYCLE]) {
    for (let seed = 1; seed <= 10; seed++) {
      const left = wallRun(range.min, 1, DX_STRAIGHT, seed, st, cycle);
      const right = wallRun(range.max, -1, DX_STRAIGHT, seed, st, cycle);
      assert.deepEqual(right, left, `seed=${seed}`);
    }
  }
});

test('舞台の幅によらず動く（最小の幅の舞台）', () => {
  const stage = { left: 0, right: BATTLE.minStageDots, startXs: [BATTLE.bodyHalfWidth, BATTLE.minStageDots - BATTLE.bodyHalfWidth], townOrigin: null };
  const st = style(0.5, 0.5, 0.5, 0.2);
  const inputs = drive({
    style: st, seed: 2, steps: 600, stage,
    frame: (i) => {
      const p = phaseAt(ATTACK_CYCLE, i * DT);
      return { self: body(BATTLE.bodyHalfWidth, 1), opponent: body(BATTLE.bodyHalfWidth + DX_STRAIGHT, -1, p.action, p.punch) };
    },
  });
  assert.equal(inputs.length, 600);
});

test('再現性：同じ種・同じ相手の動きなら同じ入力の並び、違う種では違う', () => {
  const st = style(0.6, 0.4, 0.5, 0.2);
  const run = (seed) => wallRun(MID, 1, DX_JAB, seed, st, ATTACK_CYCLE, 1000);
  assert.deepEqual(run(5), run(5));
  assert.notDeepEqual(run(5), run(6));
});
