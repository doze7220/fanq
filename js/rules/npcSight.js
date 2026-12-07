/**
 * 責務: NPC が相手について知ること：戦う人の状態から見てよいものだけで作る見た目と、反応の遅れ（少し前の見た目を受け取る）・見間違い、相手がしたことの短い覚え（読み）。
 * 相手の状態を NPC の判断のために読むのは watchOpponent だけ（holdingBack・actionMs・actionLengthMs・ステータス・HP は読まない）。届くかは battleHit.js の inReach で求める。乱数は渡された rng だけから引く。
 */
import { NPC_MIND } from '../tuning.js';
import { FIGHTER_ACTIONS, PUNCH_KINDS } from './fighter.js';
import { inReach } from './battleHit.js';

/**
 * 相手の見た目の種類（プレイヤーが画面の絵で見分けられる動き）。値は文字列。
 * @type {{ idle: string, forward: string, back: string, windup: string, jab: string, straight: string, recovery: string, flinch: string, stagger: string, guard: string, down: string }}
 */
export const SEEN_LOOKS = Object.freeze({
  /** 立っている。 */
  idle: 'idle',
  /** 前（自分の向き）へ歩いている。 */
  forward: 'forward',
  /** 後ろへ歩いている。 */
  back: 'back',
  /** ストレートの振りかぶり。 */
  windup: 'windup',
  /** ジャブを出している。 */
  jab: 'jab',
  /** ストレートを出している。 */
  straight: 'straight',
  /** パンチの戻り。 */
  recovery: 'recovery',
  /** のけぞり。 */
  flinch: 'flinch',
  /** よろけ。 */
  stagger: 'stagger',
  /** ガードの硬直。 */
  guard: 'guard',
  /** ダウン。 */
  down: 'down',
});

/**
 * 届く距離の帯。値は文字列。reachBand が返す。
 * @type {{ jab: string, straight: string, out: string }}
 */
export const REACH_BANDS = Object.freeze({
  /** ジャブも届く。 */
  jab: 'jab',
  /** ストレートだけ届く。 */
  straight: 'straight',
  /** どちらも届かない。 */
  out: 'out',
});

/**
 * 見間違いの表（このファイルの中だけ）。本当の見た目（鍵）に移ったとき、NPC が間違えて信じる見た目（値）。行の無い見た目は見間違えない。
 * 乱数を引くのは、行のある見た目に移ったときだけ（1回）。
 * @type {Readonly<Record<string, string>>}
 */
const MISREADS = Object.freeze({
  // 前へ歩いてきただけなのにパンチと思う。
  [SEEN_LOOKS.forward]: SEEN_LOOKS.windup,
  // 振りかぶりを見落とす。
  [SEEN_LOOKS.windup]: SEEN_LOOKS.idle,
  // 隙を見落とす。
  [SEEN_LOOKS.recovery]: SEEN_LOOKS.idle,
});

/**
 * 相手がしたことの短い覚え（読み）。
 * @typedef {Object} NpcRead
 * @property {string|null} kind したことの種類（パンチは PUNCH_KINDS の値、歩きは SEEN_LOOKS.forward・back）。無ければ null
 * @property {string|null} band パンチを見たときの帯（REACH_BANDS の値）。歩きと無いときは null
 * @property {number} count 続けて同じことを見た回数（NPC_MIND.readCap まで）
 */

/**
 * NPC が受け取っている相手の見え方と覚え。記録の配列は作るときに NPC_MIND.seenSlots の大きさに確保し、以後は書き換えるだけ。
 * @typedef {Object} NpcSight
 * @property {number} reactionMs 反応の遅れ（ミリ秒）
 * @property {number[]} seenAtMs 記録した時刻（環状）
 * @property {number[]} seenX 記録した相手の x（環状）
 * @property {string[]} seenLook 記録した本当の見た目（環状）
 * @property {number} writeIndex 次に書く位置
 * @property {number} count 記録に入っている数
 * @property {number} readIndex 受け取っている記録の位置
 * @property {number|null} lastX 前の刻みに見た相手の x（最初は null）
 * @property {{ x: number, facing: number }} body 受け取った相手の位置と向き（inReach・roomBehind に渡せる）
 * @property {string} trueLook 受け取った記録の本当の見た目（移りの判定用）
 * @property {string} look NPC が信じた見た目（見間違いを含む。次に移るまで変わらない）
 * @property {boolean} changed 直前の perceiveOpponent で見た目が移ったか
 * @property {NpcRead} punchRead パンチの読み（帯つき）
 * @property {NpcRead} moveRead 歩きの読み（帯なし）
 */

/**
 * 戦う人の見た目を求める。プレイヤーが画面の絵で見分けられるもの（action・出の間の punch・x・facing）だけを読む。
 * holdingBack・actionMs・actionLengthMs・stats・hp・walked・struck は読まない。後ろへ歩いているかは位置の動きの向きで見分ける（ガードの絵は受けたときしか出ないため）。
 * @param {import('./fighter.js').Fighter} fighter 見る相手
 * @param {number|null} lastX 前の刻みに見た x。null なら比べない（歩きは idle に見える）
 * @returns {string} SEEN_LOOKS の値
 * @throws {Error} 表に無い動きのとき
 */
export function seenLookOf(fighter, lastX) {
  switch (fighter.action) {
    case FIGHTER_ACTIONS.idle: return SEEN_LOOKS.idle;
    case FIGHTER_ACTIONS.walk: {
      if (lastX === null) return SEEN_LOOKS.idle;
      const d = (fighter.x - lastX) * fighter.facing;
      if (d > 0) return SEEN_LOOKS.forward;
      if (d < 0) return SEEN_LOOKS.back;
      return SEEN_LOOKS.idle;
    }
    case FIGHTER_ACTIONS.windup: return SEEN_LOOKS.windup;
    case FIGHTER_ACTIONS.extend: return fighter.punch === PUNCH_KINDS.jab ? SEEN_LOOKS.jab : SEEN_LOOKS.straight;
    case FIGHTER_ACTIONS.recovery: return SEEN_LOOKS.recovery;
    case FIGHTER_ACTIONS.flinch: return SEEN_LOOKS.flinch;
    case FIGHTER_ACTIONS.stagger: return SEEN_LOOKS.stagger;
    case FIGHTER_ACTIONS.guard: return SEEN_LOOKS.guard;
    case FIGHTER_ACTIONS.down: return SEEN_LOOKS.down;
    default: throw new Error(`seenLookOf: 表に無い動き ${fighter.action}`);
  }
}

/**
 * 読みの入れ物を作る。
 * @returns {NpcRead} 何も覚えていない読み
 */
function createRead() {
  return { kind: null, band: null, count: 0 };
}

/**
 * 相手の見え方と覚えを作る。記録の配列は NPC_MIND.seenSlots の大きさに確保する（以後は書き換えるだけ）。
 * @param {number} reactionMs 反応の遅れ（ミリ秒。js/rules/npcFighting.js の npcMind が頭のよさから換算した値）
 * @returns {NpcSight} 何も見ていない状態
 */
export function createNpcSight(reactionMs) {
  const n = NPC_MIND.seenSlots;
  return {
    reactionMs,
    seenAtMs: new Array(n).fill(0),
    seenX: new Array(n).fill(0),
    seenLook: new Array(n).fill(SEEN_LOOKS.idle),
    writeIndex: 0,
    count: 0,
    readIndex: 0,
    lastX: null,
    body: { x: 0, facing: 1 },
    trueLook: SEEN_LOOKS.idle,
    look: SEEN_LOOKS.idle,
    changed: false,
    punchRead: createRead(),
    moveRead: createRead(),
  };
}

/**
 * いまの相手の見た目を1つ記録する（乱数を引かない）。相手の戦う人の状態を NPC の判断のために読むのはここだけ。
 * 読むのは action・（出の間の）punch・x・facing だけ。毎刻み、perceiveOpponent の前に1回呼ぶ（watchOpponent → perceiveOpponent の順）。
 * 書いた所が受け取っている記録を上書きするなら、受け取りの位置を次に古い記録へ進める（seenSlots × 刻みが反応の遅れより長い限り起きない）。
 * @param {NpcSight} sight 相手の見え方と覚え
 * @param {import('./fighter.js').Fighter} opponent 相手
 * @param {number} nowMs いまの時刻（NPC の頭の時計。ミリ秒）
 * @returns {void}
 */
export function watchOpponent(sight, opponent, nowMs) {
  const n = sight.seenAtMs.length;
  const w = sight.writeIndex;
  if (sight.count === n && sight.readIndex === w) sight.readIndex = (w + 1) % n;
  sight.seenLook[w] = seenLookOf(opponent, sight.lastX);
  sight.seenX[w] = opponent.x;
  sight.seenAtMs[w] = nowMs;
  sight.lastX = opponent.x;
  sight.body.facing = opponent.facing;
  sight.writeIndex = (w + 1) % n;
  if (sight.count < n) sight.count++;
}

/**
 * 届く距離の帯を求める。届くかは inReach（ジャブ・ストレートの順）で求め、bodyGap と PUNCH[...].reach を自分で比べない。
 * @param {{ x: number }} self 自分（いまの状態。自分の状態は遅れなく分かる）
 * @param {{ x: number }} body 相手の位置（受け取った見た目の位置 sight.body）
 * @returns {string} REACH_BANDS の値
 */
export function reachBand(self, body) {
  if (inReach(self, body, PUNCH_KINDS.jab)) return REACH_BANDS.jab;
  if (inReach(self, body, PUNCH_KINDS.straight)) return REACH_BANDS.straight;
  return REACH_BANDS.out;
}

/**
 * 読みに、相手がしたことを1つ覚える（このファイルの中だけ）。同じ kind・band なら増やし（readCap まで）、違えば1つ減らし（読みが薄れる。kind・band は変えない）、
 * 減らす余地が無ければ新しい kind・band に替えて 1 にする。
 * @param {NpcRead} read 読み
 * @param {string} kind したことの種類
 * @param {string|null} band 帯（歩きは null）
 * @returns {void}
 */
function noteDeed(read, kind, band) {
  if (read.kind === kind && read.band === band) {
    read.count = Math.min(read.count + 1, NPC_MIND.readCap);
  } else if (read.count > 1) {
    read.count -= 1;
  } else {
    read.kind = kind;
    read.band = band;
    read.count = 1;
  }
}

/**
 * 信じた見た目が移ったとき、相手がしたことを覚える（このファイルの中だけ）。
 * windup → ストレート、jab → ジャブ、straight の出は直前の見た目が windup でなければ（振りかぶりを見落とした）ストレート、forward・back → 歩き。
 * パンチは帯つきで punchRead、歩きは帯なしで moveRead に覚える（歩いて近づいてからストレート、をくり返す相手の歩きがパンチの読みを切らないように分ける）。
 * @param {NpcSight} sight 相手の見え方と覚え
 * @param {{ x: number }} self 自分
 * @param {string} before 移る前に信じていた見た目
 * @returns {void}
 */
function learnDeed(sight, self, before) {
  const look = sight.look;
  if (look === SEEN_LOOKS.windup || (look === SEEN_LOOKS.straight && before !== SEEN_LOOKS.windup)) {
    noteDeed(sight.punchRead, PUNCH_KINDS.straight, reachBand(self, sight.body));
  } else if (look === SEEN_LOOKS.jab) {
    noteDeed(sight.punchRead, PUNCH_KINDS.jab, reachBand(self, sight.body));
  } else if (look === SEEN_LOOKS.forward || look === SEEN_LOOKS.back) {
    noteDeed(sight.moveRead, look, null);
  }
}

/**
 * 反応の遅れのぶん前の相手の見た目を受け取る。毎刻み、watchOpponent の後に1回呼ぶ。
 * nowMs − reactionMs 以前の記録のうち最も新しいものまで受け取りの位置を進める（無ければいちばん古い記録のまま）。それより新しい相手の変化は受け取らない。
 * 受け取った記録の位置を sight.body.x に入れる。本当の見た目が前回と違えば見た目が移ったとして、見間違いの表に行のある見た目なら乱数を1回だけ引き
 * （misreadChance 未満なら表の見た目）、sight.look を決めて changed を真にし、相手がしたことを覚える。移らなければ changed は偽で、look は変えない（見間違いは次に移るまで続く）。
 * 乱数を引くのはこのときだけ。
 * @param {NpcSight} sight 相手の見え方と覚え
 * @param {{ x: number }} self 自分
 * @param {number} nowMs いまの時刻（ミリ秒）
 * @param {{ next: function(): number }} rng 乱数（brain.rng）
 * @param {number} misreadChance 見間違える確率（0〜1）
 * @returns {void}
 */
export function perceiveOpponent(sight, self, nowMs, rng, misreadChance) {
  const n = sight.seenAtMs.length;
  const newest = (sight.writeIndex - 1 + n) % n;
  const limit = nowMs - sight.reactionMs;
  while (sight.readIndex !== newest) {
    const next = (sight.readIndex + 1) % n;
    if (sight.seenAtMs[next] > limit) break;
    sight.readIndex = next;
  }
  sight.body.x = sight.seenX[sight.readIndex];
  const actual = sight.seenLook[sight.readIndex];
  if (actual === sight.trueLook) {
    sight.changed = false;
    return;
  }
  sight.trueLook = actual;
  const before = sight.look;
  const slip = MISREADS[actual];
  sight.look = slip !== undefined && rng.next() < misreadChance ? slip : actual;
  sight.changed = true;
  learnDeed(sight, self, before);
}

/**
 * 読みの強さを求める。kind（と、帯があれば band）が合わない、または回数が NPC_MIND.readAfterRepeats 未満なら 0、
 * それ以外は (count − readAfterRepeats + 1) / (readCap − readAfterRepeats + 1)（0 より大きく 1 以下）。
 * 1〜2回の動きは読まず（反応で返す）、3回目から読み、続くほど強く、やり方を変えると1つずつ弱まって消える。
 * @param {NpcRead} read 読み
 * @param {string} kind 知りたいしたことの種類
 * @param {string} [band] 帯（歩きは省く）
 * @returns {number} 0〜1
 */
export function readStrength(read, kind, band) {
  if (read.kind !== kind) return 0;
  if (band !== undefined && read.band !== band) return 0;
  if (read.count < NPC_MIND.readAfterRepeats) return 0;
  return (read.count - NPC_MIND.readAfterRepeats + 1) / (NPC_MIND.readCap - NPC_MIND.readAfterRepeats + 1);
}
