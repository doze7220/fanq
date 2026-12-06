/**
 * 責務: NPC の戦い方（癖と反応のしやすさ）の乱数からの作成と、相手の様子から「その時点で押しているキー」を決める。
 * スタミナが足りるかは fighter.js の canAfford に聞き、ダメージ・当たるかはここで計算しない。乱数は brain.rng だけから引く。
 */
import { NPC_STYLE } from '../tuning.js';
import { FIGHTER_ACTIONS, canAfford } from './fighter.js';

/**
 * NPC の戦い方（人ごとの癖と反応のしやすさ）。
 * @typedef {Object} NpcStyle
 * @property {{ z: number, x: number, c: number, guard: number, rest: number }} weights 癖の重み（何を押しやすいか。rest は何も押さない）
 * @property {{ guardVsWindup: number, zVsGuard: number, counterVsZ: number }} react 反応する確率（0〜1）
 * @property {number} heavyCounterRatio Z への反撃を C にする割合（残りは X）
 * @property {number} reactDelayMs 相手の手を見てから反応を出すまでの遅れ（ミリ秒）
 * @property {number} thinkMs 癖で選んだ1つの押し方を続ける時間（ミリ秒）
 */

/**
 * 戦い方の状態（ルールの状態。シーンは参照を持つだけ）。
 * reaction は反応の途中の状態で、kind は 'guard'（C の振りかぶりへのガード）・'z'（ガードへの Z）・'counter'（Z への X か C）、
 * delayMs は出すまでの残りの遅れ、key は出し始めたキー（まだなら null）、holdMs は Z・X・C を押し続ける残り時間。
 * @typedef {Object} NpcBrain
 * @property {NpcStyle} style 戦い方
 * @property {{ next: function(): number, int: function(number): number, range: function(number, number): number }} rng この人の乱数（ここだけから引く）
 * @property {{ keys: string, leftMs: number }} habit 癖で選んだ押し方（'z'・'x'・'c'・'guard'・'rest'）と、その残り時間
 * @property {null|{ kind: string, delayMs: number, key: string|null, holdMs: number }} reaction 反応の途中の状態。無ければ null
 * @property {{ windup: boolean, guard: boolean, zAttack: boolean }} seen 前のティックの相手の手（始まった瞬間を見つけるため）
 */

/**
 * 癖の重みの鍵の並び（引く順）。NPC_STYLE.weights の鍵と同じ。
 * @type {readonly string[]}
 */
const HABIT_KEYS = Object.freeze(['z', 'x', 'c', 'guard', 'rest']);

/**
 * 幅 { min, max } から実数を引く。
 * @param {{ min: number, max: number }} span 幅
 * @param {{ range: function(number, number): number }} rng 乱数
 * @returns {number} min 以上 max 未満の実数
 */
function rollRange(span, rng) {
  return rng.range(span.min, span.max);
}

/**
 * NPC の戦い方を乱数から作る。引く順は weights（z・x・c・guard・rest）→ react（guardVsWindup・zVsGuard・counterVsZ）→ heavyCounterRatio → reactDelayMs → thinkMs。
 * @param {{ range: function(number, number): number }} rng 乱数（js/rules/rng.js の createRng の戻り値）
 * @returns {NpcStyle} 戦い方
 */
export function rollNpcStyle(rng) {
  const weights = {};
  for (const key of HABIT_KEYS) weights[key] = rollRange(NPC_STYLE.weights[key], rng);
  return {
    weights,
    react: {
      guardVsWindup: rollRange(NPC_STYLE.react.guardVsWindup, rng),
      zVsGuard: rollRange(NPC_STYLE.react.zVsGuard, rng),
      counterVsZ: rollRange(NPC_STYLE.react.counterVsZ, rng),
    },
    heavyCounterRatio: rollRange(NPC_STYLE.heavyCounterRatio, rng),
    reactDelayMs: rollRange(NPC_STYLE.reactDelayMs, rng),
    thinkMs: rollRange(NPC_STYLE.thinkMs, rng),
  };
}

/**
 * 戦い方の状態を作る。
 * @param {NpcStyle} style 戦い方
 * @param {{ next: function(): number }} rng この人の乱数（以後の乱数はこれだけから引く）
 * @returns {NpcBrain} 戦い方の状態（癖は最初のティックで選ぶ）
 */
export function createNpcBrain(style, rng) {
  return {
    style,
    rng,
    habit: { keys: 'rest', leftMs: 0 },
    reaction: null,
    seen: { windup: false, guard: false, zAttack: false },
  };
}

/**
 * 癖の重みに比例して、z・x・c・guard・rest から1つ引く。引いた攻撃のスタミナが足りなければ rest にする。
 * @param {NpcBrain} brain 戦い方の状態
 * @param {import('./fighter.js').Fighter} self 自分
 * @returns {string} 'z'・'x'・'c'・'guard'・'rest'
 */
function pickHabit(brain, self) {
  const weights = brain.style.weights;
  let total = 0;
  for (const key of HABIT_KEYS) total += weights[key];
  let r = brain.rng.next() * total;
  let picked = 'rest';
  for (const key of HABIT_KEYS) {
    if (r < weights[key]) {
      picked = key;
      break;
    }
    r -= weights[key];
  }
  if ((picked === 'z' || picked === 'x' || picked === 'c') && !canAfford(self, picked)) return 'rest';
  return picked;
}

/**
 * 相手の手の始まった瞬間を見つけ、反応するか決めて反応の待ちを始める。反応の途中・待ちのときは新しく決めない。
 * seen は今の値に更新する。
 * @param {NpcBrain} brain 戦い方の状態
 * @param {import('./fighter.js').Fighter} opponent 相手
 * @returns {void}
 */
function watchOpponent(brain, opponent) {
  const inStartup = opponent.action === FIGHTER_ACTIONS.startup;
  const now = {
    windup: inStartup && opponent.attack === 'c',
    guard: opponent.action === FIGHTER_ACTIONS.guard,
    zAttack: inStartup && opponent.attack === 'z',
  };
  const { seen, style } = brain;
  const events = [
    ['windup', 'guard', style.react.guardVsWindup],
    ['guard', 'z', style.react.zVsGuard],
    ['zAttack', 'counter', style.react.counterVsZ],
  ];
  for (const [name, kind, chance] of events) {
    if (now[name] && !seen[name] && brain.reaction === null && brain.rng.next() < chance) {
      brain.reaction = { kind, delayMs: style.reactDelayMs, key: null, holdMs: 0 };
    }
  }
  seen.windup = now.windup;
  seen.guard = now.guard;
  seen.zAttack = now.zAttack;
}

/**
 * 反応を1ティック進め、反応が押すキーを返す（反応が無い・待ち・終わりのときは null）。
 * 遅れが終わったティックに、押すキーを決める（Z への反撃は heavyCounterRatio で C か X。スタミナが足りなければ反応をやめる）。
 * @param {NpcBrain} brain 戦い方の状態
 * @param {import('./fighter.js').Fighter} self 自分
 * @param {import('./fighter.js').Fighter} opponent 相手
 * @param {number} dt 経過時間（ミリ秒）
 * @returns {string|null} 押すキー（'z'・'x'・'c'・'guard'）。押さないなら null
 */
function stepReaction(brain, self, opponent, dt) {
  const reaction = brain.reaction;
  if (reaction === null) return null;
  if (reaction.key === null) {
    reaction.delayMs -= dt;
    if (reaction.delayMs > 0) return null;
    if (reaction.kind === 'guard') {
      reaction.key = 'guard';
    } else if (reaction.kind === 'z') {
      if (canAfford(self, 'z')) reaction.key = 'z';
    } else if (brain.rng.next() < brain.style.heavyCounterRatio && canAfford(self, 'c')) {
      reaction.key = 'c';
    } else if (canAfford(self, 'x')) {
      reaction.key = 'x';
    }
    if (reaction.key === null) {
      brain.reaction = null;
      return null;
    }
    reaction.holdMs = NPC_STYLE.reactHoldMs;
  }
  if (reaction.key === 'guard') {
    if (opponent.action === FIGHTER_ACTIONS.startup && opponent.attack === 'c') return 'guard';
    brain.reaction = null;
    return null;
  }
  if (reaction.holdMs <= 0) {
    brain.reaction = null;
    return null;
  }
  reaction.holdMs -= dt;
  return reaction.key;
}

/**
 * NPC が「その時点で押しているキー」を決める。プレイヤーの操作と同じ BattleInput の形を返す。
 * 順に、相手の手を見る → 反応（待ちが終わったら。反応で押すキーがあればそれだけ）→ 癖（反応で押すキーが無い間。
 * 癖の残り時間が尽きたら重みで引き直し、攻撃のスタミナが足りなくなったら押さない）。
 * @param {NpcBrain} brain 戦い方の状態（書き換える）
 * @param {import('./fighter.js').Fighter} self 自分
 * @param {import('./fighter.js').Fighter} opponent 相手
 * @param {number} dt 経過時間（ミリ秒）
 * @returns {import('./fighter.js').BattleInput} 押しているキー（毎回新しい値）
 */
export function npcBattleInput(brain, self, opponent, dt) {
  watchOpponent(brain, opponent);
  const input = { z: false, x: false, c: false, guard: false };
  const reacted = stepReaction(brain, self, opponent, dt);
  if (reacted !== null) {
    input[reacted] = true;
    return input;
  }
  const habit = brain.habit;
  habit.leftMs -= dt;
  if (habit.leftMs <= 0) {
    habit.keys = pickHabit(brain, self);
    habit.leftMs = brain.style.thinkMs;
  }
  const key = habit.keys;
  if (key === 'rest') return input;
  if (key !== 'guard' && !canAfford(self, key)) return input;
  input[key] = true;
  return input;
}
