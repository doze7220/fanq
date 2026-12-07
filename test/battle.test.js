/**
 * 責務: 1試合の進行と決着（js/rules/battle.js）の、作成・1ティックの順番（入力・歩き・当たる瞬間の解決）・決着・結果の取り出しが成り立つことを確かめる。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { FIGHTER_ACTIONS as A, NO_INPUT, PUNCH_KINDS as K } from '../js/rules/fighter.js';
import { playerStats } from '../js/rules/fighterStats.js';
import { bodyGap, standardStage } from '../js/rules/battleStage.js';
import { battleOutcome, createBattle, stepBattle } from '../js/rules/battle.js';
import { BATTLE, BATTLE_VIEW, PUNCH, TOWN } from '../js/tuning.js';
import { parseTownMap } from '../js/rules/townMap.js';
import { stageFromTown } from '../js/rules/townStage.js';

/** テストの1ティックの長さ（ミリ秒。小数の誤差を避けるため整数にする）。 */
const DT = 10;
/** 無限ループを避けるための、ティック数の上限。 */
const MAX_TICKS = 2000;
/** 体の幅の半分（ドット）。 */
const HW = BATTLE.bodyHalfWidth;

/**
 * 試合を作る。二人とも playerStats で、hp・power を上書きできる。
 * @param {Object} [options] createBattle に渡す stage・timeLimitMs と、二人の hp0・hp1・power0
 * @returns {import('../js/rules/battle.js').Battle} 試合
 */
function make(options = {}) {
  const { hp0, hp1, power0, ...rest } = options;
  const stats0 = playerStats();
  if (power0 !== undefined) stats0.power = power0;
  return createBattle({
    fighters: [{ stats: stats0, hp: hp0 }, { stats: playerStats(), hp: hp1 }],
    ...rest,
  });
}

/**
 * 体と体の間が gap になるように、二人を置き直す。左に立つのは向きが右（facing 1）の人。
 * 左の人の足元の x は、既定では舞台の始まりの立ち位置（startXs）の左のほう。
 * @param {import('../js/rules/battle.js').Battle} battle 試合
 * @param {number} gap 体と体の間（ドット）
 * @param {number} [leftX] 左に立つ人の足元の x
 * @returns {void}
 */
function place(battle, gap, leftX = Math.min(...battle.stage.startXs)) {
  const [left, right] = battle.fighters[0].facing === 1 ? battle.fighters : [battle.fighters[1], battle.fighters[0]];
  left.x = leftX;
  right.x = leftX + 2 * HW + gap;
}

/**
 * 左右の入れ替わった舞台（fighters[0] が右）の試合を作る。
 * @param {Object} [options] make に渡す指定
 * @returns {import('../js/rules/battle.js').Battle} 試合
 */
function makeSwapped(options = {}) {
  const stage = standardStage();
  stage.startXs = [stage.startXs[1], stage.startXs[0]];
  return make({ ...options, stage });
}

/**
 * ジャブの1発分の長さ（振りかぶり＋出＋戻り。ミリ秒）。連打してもこれより短い間隔では当たらない。
 */
const JAB_CYCLE_MS = PUNCH.jab.windupMs + PUNCH.jab.extendMs + PUNCH.jab.recoveryMs;

/**
 * 体と体の間が空いたまま、左が右より左にいて重なっていないことを確かめる。
 * @param {import('../js/rules/battle.js').Battle} battle 試合
 * @returns {void}
 */
function assertNotCrossed(battle) {
  const [a, b] = battle.fighters;
  assert.ok(bodyGap(a, b) > -1e-9);
  assert.ok(a.x < b.x);
}

/**
 * パンチを出す入力（move なし）。
 * @param {string} kind パンチの種類
 * @returns {import('../js/rules/fighter.js').BattleInput} そのティックの入力
 */
function punchInput(kind) {
  return { move: 0, punch: kind };
}

/**
 * 最初のティックだけ kind のパンチを出し、あとは何もしない入力を返す。
 * @param {string} kind パンチの種類
 * @returns {(tick: number) => import('../js/rules/fighter.js').BattleInput} ティックから入力を作る関数
 */
function onceAt0(kind) {
  return (tick) => (tick === 0 ? punchInput(kind) : NO_INPUT);
}

/**
 * 条件が真になるまで1ティックずつ進める（条件は進めた後の試合を見る）。
 * @param {import('../js/rules/battle.js').Battle} battle 試合
 * @param {(tick: number) => [import('../js/rules/fighter.js').BattleInput, import('../js/rules/fighter.js').BattleInput]} inputsAt そのティックの二人の入力
 * @param {(battle: import('../js/rules/battle.js').Battle) => boolean} done 終わりの条件
 * @returns {number} 条件が真になったときのティック数
 */
function runUntil(battle, inputsAt, done) {
  for (let tick = 0; tick < MAX_TICKS; tick++) {
    stepBattle(battle, inputsAt(tick), DT);
    if (done(battle)) return tick + 1;
  }
  assert.fail('条件が満たされなかった');
  return MAX_TICKS;
}

test('createBattle：始まりの立ち位置・向き・舞台・HP・時間', () => {
  const battle = createBattle({ fighters: [{ stats: playerStats(), hp: 30 }, { stats: playerStats() }] });
  assert.deepEqual(battle.stage, standardStage());
  assert.equal(battle.fighters[0].x, BATTLE_VIEW.playerX);
  assert.equal(battle.fighters[1].x, BATTLE_VIEW.npcX);
  assert.equal(battle.fighters[0].facing, 1);
  assert.equal(battle.fighters[1].facing, -1);
  assert.equal(battle.fighters[0].hp, 30);
  assert.equal(battle.fighters[1].hp, playerStats().maxHp);
  assert.equal(battle.remainingMs, BATTLE.timeLimitMs);
  assert.equal(battle.elapsedMs, 0);
  assert.equal(battle.result, null);
  assert.equal(battleOutcome(battle), null);
});

test('createBattle：渡した舞台の立ち位置と向きで始まる（左右を入れ替えた舞台では向きも入れ替わる）', () => {
  const stage = standardStage();
  stage.startXs = [stage.startXs[1], stage.startXs[0]];
  const battle = make({ stage });
  assert.equal(battle.stage, stage);
  assert.equal(battle.fighters[0].x, BATTLE_VIEW.npcX);
  assert.equal(battle.fighters[0].facing, -1);
  assert.equal(battle.fighters[1].facing, 1);
});

test('始まりの距離ではジャブもストレートも届かず、振っても空振りで HP が減らない', () => {
  const battle = make();
  assert.ok(bodyGap(battle.fighters[0], battle.fighters[1]) > PUNCH.straight.reach);
  runUntil(battle, (tick) => [onceAt0(K.straight)(tick), NO_INPUT], (b) => b.fighters[0].action === A.recovery);
  assert.equal(battle.fighters[1].hp, playerStats().maxHp);
  assert.equal(battle.fighters[1].struck, null);
});

test('ジャブ：届く距離なら extendMs ほどで当たり、HP が damage×power だけ減ってのけぞる', () => {
  const battle = make();
  place(battle, PUNCH.jab.reach);
  const ticks = runUntil(battle, (tick) => [onceAt0(K.jab)(tick), NO_INPUT], (b) => b.fighters[1].struck !== null);
  assert.ok(ticks * DT >= PUNCH.jab.windupMs + PUNCH.jab.extendMs);
  assert.ok(ticks * DT <= PUNCH.jab.windupMs + PUNCH.jab.extendMs + 2 * DT);
  const defender = battle.fighters[1];
  assert.equal(defender.struck.kind, 'hit');
  assert.equal(defender.hp, playerStats().maxHp - Math.round(PUNCH.jab.damage * playerStats().power));
  assert.equal(defender.action, A.flinch);
  assert.equal(battle.fighters[0].action, A.recovery);
});

test('ストレート：ジャブの届かない距離でも、振りかぶり＋出のあとに当たる', () => {
  const battle = make();
  place(battle, PUNCH.straight.reach);
  assert.ok(PUNCH.straight.reach > PUNCH.jab.reach);
  const ticks = runUntil(battle, (tick) => [onceAt0(K.straight)(tick), NO_INPUT], (b) => b.fighters[1].struck !== null);
  const total = PUNCH.straight.windupMs + PUNCH.straight.extendMs;
  assert.ok(ticks * DT >= total);
  assert.ok(ticks * DT <= total + 2 * DT);
  assert.equal(battle.fighters[1].hp, playerStats().maxHp - Math.round(PUNCH.straight.damage * playerStats().power));
});

test('攻撃力：power が ダメージに掛かる', () => {
  const battle = make({ power0: 2 });
  place(battle, PUNCH.jab.reach);
  runUntil(battle, (tick) => [onceAt0(K.jab)(tick), NO_INPUT], (b) => b.fighters[1].struck !== null);
  assert.equal(battle.fighters[1].hp, playerStats().maxHp - Math.round(PUNCH.jab.damage * 2));
});

test('同時に出すとジャブが先に当たり、ストレートは振りかぶり中によろけて出ない（ダメージ倍）', () => {
  const battle = make();
  place(battle, 0);
  runUntil(
    battle,
    (tick) => [onceAt0(K.jab)(tick), onceAt0(K.straight)(tick)],
    (b) => b.fighters[1].struck !== null,
  );
  const defender = battle.fighters[1];
  assert.equal(defender.action, A.stagger);
  assert.equal(defender.punch, null);
  const base = PUNCH.jab.damage * playerStats().power;
  assert.equal(defender.hp, playerStats().maxHp - Math.max(BATTLE.minDamage, Math.round(base * BATTLE.staggerDamageRatio)));
  assert.equal(battle.fighters[0].hp, playerStats().maxHp);
});

test('歩き：片方だけ前へ歩いても、二人とも前へ歩いても、毎ティック重ならず左右の順が変わらない。舞台の端より外へ出ない', () => {
  const forward = { move: 1, punch: null };
  const lone = make();
  runUntil(lone, () => [forward, NO_INPUT], (b) => {
    assertNotCrossed(b);
    return bodyGap(b.fighters[0], b.fighters[1]) <= 0;
  });
  assert.ok(Math.abs(bodyGap(lone.fighters[0], lone.fighters[1])) < 1e-9);
  assert.equal(lone.fighters[1].x, lone.stage.startXs[1]);

  const battle = make();
  runUntil(battle, () => [forward, forward], (b) => {
    assertNotCrossed(b);
    return bodyGap(b.fighters[0], b.fighters[1]) <= 0;
  });
  assert.ok(Math.abs(bodyGap(battle.fighters[0], battle.fighters[1])) < 1e-9);
  assert.ok(battle.fighters[0].walked > 0);
  assert.equal(battle.fighters[0].action, A.walk);
  for (let i = 0; i < 20; i++) {
    stepBattle(battle, [forward, forward], DT);
    assertNotCrossed(battle);
  }
  assert.equal(battle.fighters[0].action, A.idle);

  const back = { move: -1, punch: null };
  for (let i = 0; i < MAX_TICKS / 2; i++) {
    stepBattle(battle, [back, back], DT);
    assertNotCrossed(battle);
  }
  assert.ok(Math.abs(battle.fighters[0].x - (battle.stage.left + HW)) < 1e-9);
  assert.ok(Math.abs(battle.fighters[1].x - (battle.stage.right - HW)) < 1e-9);
  assert.equal(battle.fighters[0].action, A.idle);
  assert.equal(battle.fighters[0].holdingBack, true);
});

test('順番：当たる瞬間と同じティックに下がると、下がった位置で届かず空振りになる', () => {
  /**
   * 左の人がジャブを出し、右の人が当たる瞬間のティックに後ろへ歩くか、止まっている試合を進めて右の人の HP を返す。
   * @param {boolean} retreat 当たる瞬間のティックに後ろへ歩くか
   * @returns {{ hp: number, struck: Object|null }} 右の人の HP と、最後に受けたパンチ（空振りなら null）
   */
  function run(retreat) {
    const battle = make();
    place(battle, PUNCH.jab.reach);
    const [attacker, defender] = battle.fighters;
    runUntil(
      battle,
      (tick) => {
        const landing = attacker.action === A.extend && attacker.actionMs + DT >= PUNCH.jab.extendMs;
        return [onceAt0(K.jab)(tick), retreat && landing ? { move: -1, punch: null } : NO_INPUT];
      },
      (b) => b.fighters[0].action === A.recovery,
    );
    return { hp: defender.hp, struck: defender.struck };
  }
  assert.ok(run(false).hp < playerStats().maxHp);
  const retreated = run(true);
  assert.equal(retreated.hp, playerStats().maxHp);
  assert.equal(retreated.struck, null);
});

test('ガード：舞台の端で後ろを押している相手には、ジャブは当たらず HP が減らない', () => {
  const battle = make();
  const [attacker, defender] = battle.fighters;
  defender.x = battle.stage.right - HW;
  attacker.x = defender.x - 2 * HW - PUNCH.jab.reach;
  runUntil(
    battle,
    (tick) => [onceAt0(K.jab)(tick), { move: -1, punch: null }],
    (b) => b.fighters[1].struck !== null,
  );
  assert.equal(defender.struck.kind, 'guard');
  assert.equal(defender.hp, playerStats().maxHp);
  assert.equal(defender.action, A.guard);
});

test('ジャブ：当てられた側は、のけぞりが解けてから後ろを押せば、次のジャブをガードできる（押し切られない）', () => {
  const battle = make();
  place(battle, PUNCH.jab.reach);
  const [attacker, defender] = battle.fighters;
  defender.x = battle.stage.right - HW;
  attacker.x = defender.x - 2 * HW - PUNCH.jab.reach;
  const jab = punchInput(K.jab);
  const back = { move: -1, punch: null };
  const firstHp = playerStats().maxHp - Math.round(PUNCH.jab.damage * playerStats().power);
  let guarded = 0;
  let lastAtMs = null;
  for (let tick = 0; tick < 6 * JAB_CYCLE_MS / DT; tick++) {
    stepBattle(battle, [jab, defender.struck === null ? NO_INPUT : back], DT);
    if (defender.struck !== null && defender.struck.atMs !== lastAtMs) {
      lastAtMs = defender.struck.atMs;
      if (defender.struck.kind === 'guard') guarded++;
    }
    if (defender.struck !== null) assert.equal(defender.hp, firstHp);
  }
  assert.equal(defender.hp, firstHp);
  assert.ok(guarded >= 2);
});

test('ジャブ：毎ティック押し続けても、当たる間隔は振りかぶり＋出＋戻りより短くならない', () => {
  const battle = make();
  place(battle, PUNCH.jab.reach);
  const [, defender] = battle.fighters;
  const jab = punchInput(K.jab);
  const hitAts = [];
  for (let tick = 0; tick < 6 * JAB_CYCLE_MS / DT; tick++) {
    stepBattle(battle, [jab, NO_INPUT], DT);
    const struck = defender.struck;
    if (struck !== null && struck.kind === 'hit' && hitAts[hitAts.length - 1] !== struck.atMs) hitAts.push(struck.atMs);
  }
  assert.ok(hitAts.length >= 2);
  for (let i = 1; i < hitAts.length; i++) assert.ok(hitAts[i] - hitAts[i - 1] >= JAB_CYCLE_MS);
  assert.ok(hitAts.length <= Math.floor(battle.elapsedMs / JAB_CYCLE_MS) + 1);
});

test('同じティックに二人のパンチが当たると、二人とも HP が減ってのけぞる（左右を入れ替えても同じ）', () => {
  for (const build of [make, makeSwapped]) {
    const battle = build();
    place(battle, PUNCH.jab.reach);
    runUntil(battle, (tick) => [onceAt0(K.jab)(tick), onceAt0(K.jab)(tick)], (b) => b.fighters[0].struck !== null);
    for (const fighter of battle.fighters) {
      assert.equal(fighter.hp, playerStats().maxHp - Math.round(PUNCH.jab.damage * playerStats().power));
      assert.equal(fighter.action, A.flinch);
      assert.equal(fighter.struck.kind, 'hit');
    }
  }
});

test('決着：HP が1の相手にパンチが当たると負け。負けた側はダウン、勝った側は待機', () => {
  const battle = make({ hp1: 1 });
  place(battle, PUNCH.jab.reach);
  runUntil(battle, (tick) => [onceAt0(K.jab)(tick), NO_INPUT], (b) => b.result !== null);
  assert.equal(battle.result.winner, 0);
  assert.equal(battle.result.reason, 'ko');
  assert.equal(battle.fighters[1].hp, 0);
  assert.equal(battle.fighters[1].action, A.down);
  assert.equal(battle.fighters[0].action, A.idle);
});

test('決着：何もしない二人は timeLimitMs で引き分け（timeUp）', () => {
  const timeLimitMs = 2 * JAB_CYCLE_MS;
  const battle = make({ timeLimitMs });
  let trueCount = 0;
  for (let i = 0; i < 2 * Math.ceil(timeLimitMs / DT); i++) {
    if (stepBattle(battle, [NO_INPUT, NO_INPUT], DT)) trueCount++;
  }
  assert.equal(trueCount, 1);
  assert.equal(battle.result.winner, null);
  assert.equal(battle.result.reason, 'timeUp');
  assert.equal(battle.remainingMs, 0);
});

test('決着：HP が1どうしが同じティックにパンチを当てると引き分け（doubleKo）', () => {
  const battle = make({ hp0: 1, hp1: 1 });
  place(battle, PUNCH.jab.reach);
  runUntil(battle, (tick) => [onceAt0(K.jab)(tick), onceAt0(K.jab)(tick)], (b) => b.result !== null);
  assert.equal(battle.result.winner, null);
  assert.equal(battle.result.reason, 'doubleKo');
  assert.equal(battle.fighters[0].action, A.down);
  assert.equal(battle.fighters[1].action, A.down);
});

test('決着：決着したティックだけ true で、その後は状態が変わらない', () => {
  const battle = make({ hp1: 1 });
  place(battle, PUNCH.jab.reach);
  let trueCount = 0;
  for (let i = 0; i < MAX_TICKS; i++) {
    if (stepBattle(battle, [onceAt0(K.jab)(i), NO_INPUT], DT)) trueCount++;
    if (battle.result !== null) break;
  }
  assert.equal(trueCount, 1);
  const snapshot = JSON.stringify(battle);
  assert.equal(stepBattle(battle, [{ move: 1, punch: K.straight }, { move: -1, punch: K.jab }], DT), false);
  assert.equal(JSON.stringify(battle), snapshot);
});

test('battleOutcome：決着前は null、決着後は勝敗と残りの HP', () => {
  const battle = make({ hp1: 1 });
  place(battle, PUNCH.jab.reach);
  assert.equal(battleOutcome(battle), null);
  runUntil(battle, (tick) => [onceAt0(K.jab)(tick), NO_INPUT], (b) => b.result !== null);
  const outcome = battleOutcome(battle);
  assert.equal(outcome.winner, 0);
  assert.equal(outcome.reason, 'ko');
  assert.deepEqual(outcome.fighters, [
    { hp: battle.fighters[0].hp, x: battle.fighters[0].x },
    { hp: 0, x: battle.fighters[1].x },
  ]);
});

test('地図から作った舞台でプレイヤーが右に立つと、プレイヤーは左向きで、前へ歩くと x が減る。結果に終わりの x が入る', () => {
  const tile = TOWN.tileDots;
  const rows = [];
  for (let r = 0; r < 3; r += 1) rows.push((r === 0 ? '@' : ',') + ','.repeat(29));
  const map = parseTownMap(rows);
  const y = 2 * tile;
  const stage = stageFromTown(map, { x: 15 * tile + 3 * tile, y }, { x: 15 * tile, y });
  assert.ok(stage.startXs[0] > stage.startXs[1]);
  const battle = make({ stage, timeLimitMs: 30 * DT });
  assert.equal(battle.fighters[0].facing, -1);
  assert.equal(battle.fighters[1].facing, 1);
  const startX = battle.fighters[0].x;
  for (let i = 0; i < 10; i++) stepBattle(battle, [{ move: 1, punch: null }, NO_INPUT], DT);
  assert.ok(battle.fighters[0].x < startX);
  assert.ok(bodyGap(battle.fighters[1], battle.fighters[0]) > -1e-9);
  runUntil(battle, () => [NO_INPUT, NO_INPUT], (b) => b.result !== null);
  const outcome = battleOutcome(battle);
  assert.equal(outcome.fighters[0].x, battle.fighters[0].x);
  assert.equal(outcome.fighters[1].x, battle.fighters[1].x);
});
