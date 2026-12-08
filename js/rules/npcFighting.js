/**
 * 責務: NPC の戦い方：癖の乱数からの作成（頭のよさは受け取る）と働きの数値への換算、頭の状態の作成、自分の状態と相手の見た目（npcSight.js）と舞台から「そのティックの入力」（前後の歩き・パンチ）を決めること。
 * 相手の状態は npcSight.js の watchOpponent に渡すだけで、ここで読まない。届くかは inReach（reachBand）、後ろの端までの残りは battleStage.js の roomBehind で求める。乱数は brain.rng だけから引く。
 */
import { NPC_STYLE, NPC_MIND } from '../tuning.js';
import { PUNCH_KINDS } from './fighter.js';
import { roomBehind } from './battleStage.js';
import {
  SEEN_LOOKS, REACH_BANDS, createNpcSight, watchOpponent, perceiveOpponent, reachBand, readStrength,
} from './npcSight.js';

/**
 * NPC の癖と頭のよさ（人ごとに少し違う。NPC を作るときに1回だけ決まり、以後変わらない）。
 * @typedef {Object} NpcStyle
 * @property {number} aggression 攻めっ気（0〜1。前へ出る・手を出す多さ）
 * @property {number} guarding ガードのしやすさ（0〜1。下がってガードする多さ）
 * @property {number} straightBias ジャブも届くときにストレートを選ぶ確率（0〜1）
 * @property {number} smarts 頭のよさ（0〜1。反応の速さ・見間違いとためらいの少なさ・読みの正確さをまとめて変える。npcMind で働きの数値になる）
 */

/**
 * 頭のよさから換算した、頭の働きの数値。
 * @typedef {Object} NpcMind
 * @property {number} reactionMs 反応の遅れ（ミリ秒。高いほど短い）
 * @property {number} thinkMs 考える間の基準（ミリ秒。高いほど短い）
 * @property {number} misreadChance 見間違える確率（高いほど低い）
 * @property {number} hesitateChance ためらう確率（高いほど低い）
 * @property {number} readChance 読んだやり方に返す確率の基準（高いほど高い）
 * @property {number} readSlipChance 読みが外れて隣の帯で読んでしまう確率（高いほど低い）
 */

/**
 * 頭の状態（ルールの状態。シーンは参照を持つだけ）。刻みごとにオブジェクトを作らず、項目を書き換える。
 * @typedef {Object} NpcBrain
 * @property {NpcStyle} style 癖と頭のよさ
 * @property {NpcMind} mind 頭の働きの数値（style.smarts から換算）
 * @property {{ next: function(): number, int: function(number): number, range: function(number, number): number }} rng この人の乱数（以後の乱数はここだけから引く）
 * @property {import('./npcSight.js').NpcSight} sight 相手の見え方と覚え
 * @property {number} clockMs 頭の時計（ミリ秒。渡された dt の足し算だけで進む。作ったとき 0）
 * @property {number} untilThinkMs 次に考えるまでの残り（ミリ秒）
 * @property {string|null} lastBand 前の刻みの届く帯（null で始まる）
 * @property {-1|0|1} planMove 歩きの企て
 * @property {number} planUntilMs 歩きの企てを続ける頭の時計の時刻（ミリ秒）
 * @property {boolean} planStepIn 踏み込んでジャブを出す企てか
 * @property {number|null} intentAtMs 後で実行する企てを実行する頭の時計の時刻（null なら企て無し）
 * @property {string|null} intentPunch 後で出すパンチの種類（null なら出さない）
 * @property {-1|0|1|null} intentMove 後で実行する歩き（null なら歩きは変えない）
 * @property {number} intentHoldMs 後で実行する歩きの長さ（ミリ秒）
 */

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
 * NPC の癖を乱数から作る。引く順は aggression → guarding → straightBias（すべて rng.range(min, max)。3回）。
 * @param {{ range: function(number, number): number }} rng 乱数（js/rules/rng.js の createRng の戻り値）
 * @param {number} smarts 頭のよさ（0〜1。NPC ごとの値は js/rules/roster.js の npcProfile が引く。そのまま入れ、乱数を引かない）
 * @returns {NpcStyle} 癖と頭のよさ
 */
export function rollNpcStyle(rng, smarts) {
  const aggression = rollRange(NPC_STYLE.aggression, rng);
  const guarding = rollRange(NPC_STYLE.guarding, rng);
  const straightBias = rollRange(NPC_STYLE.straightBias, rng);
  return { aggression, guarding, straightBias, smarts };
}

/**
 * dull（頭のよさ 0）と sharp（頭のよさ 1）の間を直線に換算する。
 * @param {{ dull: number, sharp: number }} pair 頭のよさ 0 と 1 のときの値
 * @param {number} smarts 0〜1 に収めた頭のよさ
 * @returns {number} dull + (sharp − dull) × smarts
 */
function lerpMind(pair, smarts) {
  return pair.dull + (pair.sharp - pair.dull) * smarts;
}

/**
 * 頭のよさ（0〜1 に収める）から頭の働きの数値を作る。NPC_MIND の { dull, sharp } の項目を直線に換算する。
 * 高いほど反応・考える間が短く、見間違い・ためらい・読みの外れが少なく、読んで返す確率が高い。
 * @param {number} smarts 頭のよさ（範囲の外は 0〜1 に収める）
 * @returns {NpcMind} 頭の働きの数値
 */
export function npcMind(smarts) {
  const s = Math.min(1, Math.max(0, smarts));
  return {
    reactionMs: lerpMind(NPC_MIND.reactionMs, s),
    thinkMs: lerpMind(NPC_MIND.thinkMs, s),
    misreadChance: lerpMind(NPC_MIND.misreadChance, s),
    hesitateChance: lerpMind(NPC_MIND.hesitateChance, s),
    readChance: lerpMind(NPC_MIND.readChance, s),
    readSlipChance: lerpMind(NPC_MIND.readSlipChance, s),
  };
}

/**
 * 次に考えるまでの間（ミリ秒）を引く。mind.thinkMs × (1 + NPC_MIND.thinkJitter × (2r − 1))（r ＝ brain.rng.next()。乱数を1回引く）。このファイルの中だけで使う。
 * @param {NpcBrain} brain 頭の状態（rng から1回引く。mind が作ってあること）
 * @returns {number} 間（ミリ秒。正）
 */
function nextThinkMs(brain) {
  const r = brain.rng.next();
  return brain.mind.thinkMs * (1 + NPC_MIND.thinkJitter * (2 * r - 1));
}

/**
 * 頭の状態を作る。mind は npcMind(style.smarts)、sight は createNpcSight(mind.reactionMs)、企ては無し・planMove 0、
 * untilThinkMs は最初の考える間（nextThinkMs で乱数を1回だけ引く）。
 * @param {NpcStyle} style 癖と頭のよさ
 * @param {{ next: function(): number }} rng この人の乱数（以後の乱数はこれだけから引く）
 * @returns {NpcBrain} 頭の状態
 */
export function createNpcBrain(style, rng) {
  const mind = npcMind(style.smarts);
  const brain = {
    style,
    mind,
    rng,
    sight: createNpcSight(mind.reactionMs),
    clockMs: 0,
    untilThinkMs: 0,
    lastBand: null,
    planMove: 0,
    planUntilMs: 0,
    planStepIn: false,
    intentAtMs: null,
    intentPunch: null,
    intentMove: null,
    intentHoldMs: 0,
  };
  brain.untilThinkMs = nextThinkMs(brain);
  return brain;
}

/**
 * パンチを選ぶ（このファイルの中だけ）。帯が jab なら、乱数を1回引き style.straightBias 未満ならストレート、そうでなければジャブ。
 * 帯が straight ならストレート（乱数を引かない）。out なら null。
 * @param {NpcBrain} brain 頭の状態
 * @param {string} band 届く帯（REACH_BANDS の値）
 * @returns {string|null} PUNCH_KINDS の値か null
 */
function choosePunch(brain, band) {
  if (band === REACH_BANDS.jab) return brain.rng.next() < brain.style.straightBias ? PUNCH_KINDS.straight : PUNCH_KINDS.jab;
  if (band === REACH_BANDS.straight) return PUNCH_KINDS.straight;
  return null;
}

/**
 * 歩きの企てを立てる（このファイルの中だけ）。
 * @param {NpcBrain} brain 頭の状態（書き換える）
 * @param {-1|0|1} move 歩き
 * @param {number} holdMs 続ける長さ（ミリ秒）
 * @param {boolean} stepIn 踏み込んでジャブを出す企てか
 * @returns {void}
 */
function planWalk(brain, move, holdMs, stepIn) {
  brain.planMove = move;
  brain.planUntilMs = brain.clockMs + holdMs;
  brain.planStepIn = stepIn;
}

/**
 * 後で実行する企てを立てる（このファイルの中だけ。まだ実行していない企ては置き換える）。乱数を引かない。
 * @param {NpcBrain} brain 頭の状態（書き換える）
 * @param {string|null} punch 後で出すパンチ（null なら出さない）
 * @param {-1|0|1|null} move 後で実行する歩き（null なら歩きは変えない）
 * @param {number} holdMs 歩きの長さ（ミリ秒）
 * @param {number} delayMs 実行までの遅れ（ミリ秒）
 * @returns {void}
 */
function setIntent(brain, punch, move, holdMs, delayMs) {
  brain.intentAtMs = brain.clockMs + delayMs;
  brain.intentPunch = punch;
  brain.intentMove = move;
  brain.intentHoldMs = holdMs;
}

/**
 * ためらいの遅れを決める（このファイルの中だけ）。乱数を1回引く。
 * @param {NpcBrain} brain 頭の状態
 * @returns {number} ためらえば NPC_MIND.hesitateMs、そうでなければ 0
 */
function hesitateDelay(brain) {
  return brain.rng.next() < brain.mind.hesitateChance ? NPC_MIND.hesitateMs : 0;
}

/**
 * 見た目が移ったことへの反応を決める（このファイルの中だけ。見た目は反応の遅れのぶん前のもの）。
 * 振りかぶり（帯が out でない）を見たら、乱数 < guarding × guardChance で守りの企て（move −1。壁を背負っていれば guardHoldMs、そうでなければ retreatMs）をためらい付きで立てる。
 * 戻り・のけぞり・よろけ（帯が out でない）を見たら、乱数 < aggression × punishChance で手の企て（choosePunch）をためらい付きで立てる。
 * @param {NpcBrain} brain 頭の状態（書き換える）
 * @param {string} band 届く帯
 * @param {boolean} selfAtWall 自分が壁に近いか
 * @returns {void}
 */
function reactToLook(brain, band, selfAtWall) {
  if (band === REACH_BANDS.out) return;
  const look = brain.sight.look;
  const style = brain.style;
  if (look === SEEN_LOOKS.windup) {
    if (brain.rng.next() < style.guarding * NPC_MIND.guardChance) {
      setIntent(brain, null, -1, selfAtWall ? NPC_MIND.guardHoldMs : NPC_MIND.retreatMs, hesitateDelay(brain));
    }
  } else if (look === SEEN_LOOKS.recovery || look === SEEN_LOOKS.flinch || look === SEEN_LOOKS.stagger) {
    if (brain.rng.next() < style.aggression * NPC_MIND.punishChance) {
      const punch = choosePunch(brain, band);
      setIntent(brain, punch, null, 0, hesitateDelay(brain));
    }
  }
}

/**
 * 読みで返す（このファイルの中だけ）。パンチの読み（sight.punchRead）の強さを帯で求め（強さが 0 で、読みの帯がいまの帯の隣なら、乱数 < readSlipChance で隣の帯の強さで読む）、
 * 乱数 < readChance × 強さ なら返す。ストレートを読んで帯が jab ならジャブの企て（すぐ）、帯が straight なら踏み込んでジャブの企て（stepInMs・planStepIn）。
 * ジャブを読んで帯が jab か straight なら守りの企て（乱数 < guarding か壁を背負っていれば guardHoldMs、そうでなければ retreatMs）。帯が out なら返さない。
 * @param {NpcBrain} brain 頭の状態（書き換える）
 * @param {string} band 届く帯
 * @param {boolean} selfAtWall 自分が壁に近いか
 * @returns {boolean} 何かを立てたか
 */
function answerRead(brain, band, selfAtWall) {
  const read = brain.sight.punchRead;
  if (read.kind === null || band === REACH_BANDS.out) return false;
  let s = readStrength(read, read.kind, band);
  if (s === 0 && read.band !== null && read.band !== REACH_BANDS.out && read.band !== band) {
    const slipped = readStrength(read, read.kind, read.band);
    if (slipped > 0 && brain.rng.next() < brain.mind.readSlipChance) s = slipped;
  }
  if (s <= 0 || !(brain.rng.next() < brain.mind.readChance * s)) return false;
  if (read.kind === PUNCH_KINDS.straight) {
    if (band === REACH_BANDS.jab) {
      setIntent(brain, PUNCH_KINDS.jab, null, 0, 0);
    } else {
      planWalk(brain, 1, NPC_MIND.stepInMs, true);
    }
  } else {
    const hold = selfAtWall || brain.rng.next() < brain.style.guarding ? NPC_MIND.guardHoldMs : NPC_MIND.retreatMs;
    setIntent(brain, null, -1, hold, 0);
  }
  return true;
}

/**
 * 帯ごとに考える（このファイルの中だけ。考える刻みに1回。乱数 r を1回引き、確率は上から順に足した閾値で比べる）。
 * out：相手が前へ出続けると読んでいれば待つ。そうでなければ r < aggression + bonus で近づく（次に考えるまで）、それ以外は待つ。
 * straight：pP ストレート（ためらえば待つ）、pS 踏み込む、pR 下がる、それ以外は待つ（ジャブは出さない）。壁を背負っていれば pS に aggression × stepInChance を足し、下がる長さを guardHoldMs にする。
 * jab：pP で choosePunch（ためらえば出さない）、pR 下がる、それ以外はその場。
 * bonus は、相手が壁に近い・下がり続けると読んでいるときの aggression × pressBonus。
 * @param {NpcBrain} brain 頭の状態（書き換える）
 * @param {string} band 届く帯
 * @param {boolean} selfAtWall 自分が壁に近いか
 * @param {boolean} opponentAtWall 相手（受け取った見た目の位置）が壁に近いか
 * @returns {void}
 */
function thinkByBand(brain, band, selfAtWall, opponentAtWall) {
  const style = brain.style;
  const sight = brain.sight;
  const r = brain.rng.next();
  const untilThink = Math.max(0, brain.untilThinkMs);
  const bonus = opponentAtWall || readStrength(sight.moveRead, SEEN_LOOKS.back) > 0 ? style.aggression * NPC_MIND.pressBonus : 0;
  const pP = style.aggression * NPC_MIND.punchChance;
  const pR = style.guarding * NPC_MIND.retreatChance;
  const retreatMs = selfAtWall ? NPC_MIND.guardHoldMs : NPC_MIND.retreatMs;
  if (band === REACH_BANDS.out) {
    const forward = readStrength(sight.moveRead, SEEN_LOOKS.forward);
    if (forward > 0 && brain.rng.next() < brain.mind.readChance * forward) {
      planWalk(brain, 0, untilThink, false);
    } else if (r < style.aggression + bonus) {
      planWalk(brain, 1, untilThink, false);
    } else {
      planWalk(brain, 0, untilThink, false);
    }
  } else if (band === REACH_BANDS.straight) {
    const pS = style.aggression * NPC_MIND.stepInChance * (selfAtWall ? 2 : 1) + bonus;
    if (r < pP) {
      planWalk(brain, 0, untilThink, false);
      if (hesitateDelay(brain) === 0) setIntent(brain, PUNCH_KINDS.straight, null, 0, 0);
    } else if (r < pP + pS) {
      planWalk(brain, 1, untilThink, false);
    } else if (r < pP + pS + pR) {
      planWalk(brain, -1, retreatMs, false);
    } else {
      planWalk(brain, 0, untilThink, false);
    }
  } else if (r < pP) {
    planWalk(brain, 0, untilThink, false);
    const punch = choosePunch(brain, band);
    if (hesitateDelay(brain) === 0) setIntent(brain, punch, null, 0, 0);
  } else if (r < pP + pR) {
    planWalk(brain, -1, retreatMs, false);
  } else {
    planWalk(brain, 0, untilThink, false);
  }
}

/**
 * NPC が「そのティックの入力」（前後の歩きとパンチ）を決める。プレイヤーの操作と同じ BattleInput の形を返す。
 * プレイヤーとの戦闘（js/scenes/battleScene.js）と描画なしの戦闘（js/rules/battleAuto.js）が、同じ引数の形で同じこの関数を呼ぶ。
 * 順番は次のとおり（入れ替えない）：
 *  1. 時間と見る：clockMs += dt、untilThinkMs −= dt。watchOpponent → perceiveOpponent（毎刻み1回ずつこの順。相手の状態は watchOpponent に渡すだけで、ここでは読まない）。
 *  2. 事実：band = reachBand(self, sight.body)（届くかは inReach で求め、数え直さない）、selfAtWall・opponentAtWall は roomBehind（battleStage.js）が wallNearDots 以下か。bandEntered・lastBand。
 *  3. 反応（sight.changed のときだけ）：reactToLook。新しい企ては、まだ実行していない企てを置き換える。
 *  4. 読みと考える（実行待ちの企てが無いときだけ）：考える刻み（untilThinkMs ≤ 0。untilThinkMs += nextThinkMs）か帯に入った刻みなら読み（answerRead）を試し、何も立てず考える刻みなら帯ごとに考える（thinkByBand）。
 *  5. 企ての実行：時刻が来た企て（パンチの候補・歩き）を実行して消す。踏み込む企てで帯が jab になった刻みは、パンチの候補が無ければジャブを候補にし、すでに候補があってもどちらも歩きの企てを終える（歩き続けない）。
 *  6. 出す：パンチの候補を帯で絞る（ジャブは帯が jab のときだけ、ストレートは帯が out でないときだけ。合わなければ null）。move は企ての続く間だけ planMove、そうでなければ 0。
 * 相手の戦う人の状態（HP・ステータス・holdingBack・動きの長さなど）は読まず、npcSight.js の見た目（少し前のもの）だけで決める。
 * 下がる・ガードはどちらも move −1（ガードになるかは battleHit.js の決まり。NPC は判断しない）。パンチを出せないときに出した分はルールが捨てる（NPC は判断しない）。
 * ダメージ・ヒットかガードかは計算しない。乱数は brain.rng だけから引く。時間は渡された dt の足し算だけで進める。
 * @param {NpcBrain} brain 戦い方の状態（書き換える）
 * @param {import('./fighter.js').Fighter} self 自分
 * @param {import('./fighter.js').Fighter} opponent 相手（watchOpponent に渡すだけ）
 * @param {import('./battleStage.js').BattleStage} stage 舞台（壁までの距離を roomBehind で求める）
 * @param {number} dt 経過時間（ミリ秒）
 * @returns {import('./fighter.js').BattleInput} そのティックの入力（毎回新しい値）
 */
export function npcBattleInput(brain, self, opponent, stage, dt) {
  const sight = brain.sight;
  brain.clockMs += dt;
  brain.untilThinkMs -= dt;
  watchOpponent(sight, opponent, brain.clockMs);
  perceiveOpponent(sight, self, brain.clockMs, brain.rng, brain.mind.misreadChance);

  const band = reachBand(self, sight.body);
  const selfAtWall = roomBehind(stage, self) <= NPC_MIND.wallNearDots;
  const opponentAtWall = roomBehind(stage, sight.body) <= NPC_MIND.wallNearDots;
  const bandEntered = band !== brain.lastBand;
  brain.lastBand = band;

  if (sight.changed) reactToLook(brain, band, selfAtWall);

  if (brain.intentAtMs === null) {
    const think = brain.untilThinkMs <= 0;
    if (think) brain.untilThinkMs += nextThinkMs(brain);
    if (think || bandEntered) {
      const answered = answerRead(brain, band, selfAtWall);
      if (!answered && think) thinkByBand(brain, band, selfAtWall, opponentAtWall);
    }
  }

  let candidate = null;
  if (brain.intentAtMs !== null && brain.clockMs >= brain.intentAtMs) {
    candidate = brain.intentPunch;
    if (brain.intentMove !== null) planWalk(brain, brain.intentMove, brain.intentHoldMs, false);
    brain.intentAtMs = null;
    brain.intentPunch = null;
    brain.intentMove = null;
  }
  if (brain.planStepIn && brain.clockMs >= brain.planUntilMs) brain.planStepIn = false;
  if (brain.planStepIn && band === REACH_BANDS.jab) {
    if (candidate === null) candidate = PUNCH_KINDS.jab;
    planWalk(brain, 0, 0, false);
  }

  let punch = candidate;
  if (punch === PUNCH_KINDS.jab && band !== REACH_BANDS.jab) punch = null;
  if (punch === PUNCH_KINDS.straight && band === REACH_BANDS.out) punch = null;
  const move = brain.clockMs < brain.planUntilMs ? brain.planMove : 0;
  return { move, punch };
}
