/**
 * 責務: 戦う人の状態（ルール）を読んで、動きに合った人の絵を戦闘の画面の足元の位置に描き、当たり・ガードの印を描く。
 * 状態は読むだけで書き換えない。
 */
import { BATTLE_VIEW } from '../tuning.js';
import { PersonPainter, walkFrame } from './personView.js';

/**
 * 焼き付ける動きの鍵の一覧（js/view/personArt.js の PERSON_POSES の鍵。歩き 'walk' は2コマ焼き付く）。
 * @type {readonly string[]}
 */
export const FIGHTER_POSE_KEYS = Object.freeze(['idle', 'walk', 'attack', 'windup', 'straight', 'guard', 'flinch', 'stagger', 'down']);

/**
 * 動きから絵への表（パンチと歩き以外）。鍵は js/rules/fighter.js の FIGHTER_ACTIONS の値の文字列（view は rules を import できないため文字列で持つ。
 * 動きを足すときは js/rules/fighter.js の先頭のコメントの手順に従ってここにも足す）。値は焼き付けた絵の鍵（FIGHTER_POSE_KEYS）。
 * windup は振りかぶりの絵。歩き（walk）とパンチの出・戻り（extend・recovery）は drawFighter が別に選ぶのでここに無い。
 * @type {Readonly<Record<string, string>>}
 */
const ACTION_POSES = Object.freeze({
  idle: 'idle',
  windup: 'windup',
  flinch: 'flinch',
  stagger: 'stagger',
  guard: 'guard',
  down: 'down',
});

/**
 * パンチの種類から絵への表（出・戻りの絵）。鍵は js/rules/fighter.js の PUNCH_KINDS の値の文字列。
 * パンチを足すときは js/rules/fighter.js の先頭のコメントの手順に従ってここにも足す。値は焼き付けた絵の鍵（FIGHTER_POSE_KEYS）。
 * @type {Readonly<Record<string, string>>}
 */
const PUNCH_POSES = Object.freeze({
  jab: 'attack',
  straight: 'straight',
});

/** 歩きの絵の鍵（FIGHTER_ACTIONS の walk の値と、PERSON_POSES の歩きの鍵は同じ文字列）。 */
const WALK_ACTION = 'walk';

/** パンチの出・戻りの動きの値（js/rules/fighter.js の FIGHTER_ACTIONS の extend・recovery と同じ文字列）。 */
const PUNCH_ACTIONS = Object.freeze(['extend', 'recovery']);

/**
 * 火花の色（中央と、まわり）。
 * @type {{ center: string, arm: string }}
 */
const SPARK_COLORS = Object.freeze({ center: '#ffffff', arm: '#ffd93b' });

/**
 * ガードの印の文字と色。
 * @type {{ text: string, color: string }}
 */
const GUARD_MARK = Object.freeze({ text: 'ガード', color: '#ffffff' });

/**
 * 当たりの種類（js/rules/battleHit.js の戻り値の kind と同じ文字列）のうち、ガードのもの。
 * @type {string}
 */
const KIND_GUARD = 'guard';

/**
 * 戦う人の描き方。人の絵を動きごとに焼き付けて持ち、戦う人の状態から選んで描く。
 * Engine.start の後（シーンの init）で作り、シーンの destroy で `dispose()` する。
 */
export class FighterPainter {
  /**
   * 焼き付けを作る。
   * @param {number[]} looks 使う見た目の番号の一覧
   * @throws {Error} PersonPainter が PERSON_POSES に無い鍵で投げる
   */
  constructor(looks) {
    /** @type {PersonPainter} 倍率 BATTLE_VIEW.scale で焼き付けた人の絵 */
    this.painter = new PersonPainter(looks, FIGHTER_POSE_KEYS, { scale: BATTLE_VIEW.scale });
  }

  /**
   * 戦う人1人と、当たりの印を描く。状態は読むだけ。
   * 位置は fighter.x、向きは fighter.facing（1 なら右向き、-1 なら左向き）を読む。
   * @param {CanvasRenderingContext2D} ctx 描く先
   * @param {import('../rules/fighter.js').Fighter} fighter 戦う人の状態（読むだけ）
   * @param {{ look: number, nowMs: number }} placement look は見た目の番号、nowMs は試合の経過時間（battle.elapsedMs）
   * @returns {void}
   * @throws {Error} 表に無い動き・パンチの種類のとき、焼き付けていない見た目の番号のとき
   */
  drawFighter(ctx, fighter, { look, nowMs }) {
    const x = fighter.x;
    const sign = fighter.facing;
    const facing = sign === 1 ? 'right' : 'left';
    const { poseKey, frame } = this.poseOfFighter(fighter);
    this.painter.drawPose(ctx, look, poseKey, frame, facing, x, BATTLE_VIEW.footY);
    const struck = fighter.struck;
    if (struck !== null && nowMs - struck.atMs < BATTLE_VIEW.markMs) {
      this.drawMark(ctx, struck.kind, x + sign * BATTLE_VIEW.markOffsetX, BATTLE_VIEW.footY - BATTLE_VIEW.markOffsetY);
    }
  }

  /**
   * 戦う人の状態から絵の鍵とコマを選ぶ。歩きは walkFrame(fighter.walked)、パンチの出・戻りはパンチの種類の表、ほかは動きの表。
   * @param {import('../rules/fighter.js').Fighter} fighter 戦う人の状態（読むだけ）
   * @returns {{ poseKey: string, frame: number }} 絵の鍵とコマ
   * @throws {Error} 表に無い動き・パンチの種類のとき
   */
  poseOfFighter(fighter) {
    if (fighter.action === WALK_ACTION) return { poseKey: WALK_ACTION, frame: walkFrame(fighter.walked) };
    if (PUNCH_ACTIONS.includes(fighter.action)) {
      const poseKey = PUNCH_POSES[fighter.punch];
      if (poseKey === undefined) throw new Error(`fighterView: パンチの種類 '${fighter.punch}' の絵がありません`);
      return { poseKey, frame: 0 };
    }
    const poseKey = ACTION_POSES[fighter.action];
    if (poseKey === undefined) throw new Error(`fighterView: 動き '${fighter.action}' の絵がありません`);
    return { poseKey, frame: 0 };
  }

  /**
   * 当たりの印を描く。ヒットは火花（十字に並べた四角）、ガードは文字。
   * @param {CanvasRenderingContext2D} ctx 描く先
   * @param {string} kind 'hit' か 'guard'
   * @param {number} x 印の中心のドット x
   * @param {number} y 印の中心のドット y
   * @returns {void}
   */
  drawMark(ctx, kind, x, y) {
    const scale = BATTLE_VIEW.scale;
    ctx.save();
    if (kind === KIND_GUARD) {
      ctx.font = `${BATTLE_VIEW.markTextSize}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = GUARD_MARK.color;
      ctx.fillText(GUARD_MARK.text, Math.round(x) * scale, Math.round(y) * scale);
    } else {
      const d = BATTLE_VIEW.sparkDots;
      // 中央の四角の左上（中心 (x, y) から d/2 ドット引いた位置）
      const cx = Math.round(x - d / 2);
      const cy = Math.round(y - d / 2);
      ctx.fillStyle = SPARK_COLORS.arm;
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        ctx.fillRect((cx + dx * d) * scale, (cy + dy * d) * scale, d * scale, d * scale);
      }
      ctx.fillStyle = SPARK_COLORS.center;
      ctx.fillRect(cx * scale, cy * scale, d * scale, d * scale);
    }
    ctx.restore();
  }

  /**
   * 焼き付けを手放す。
   * @returns {void}
   */
  dispose() {
    this.painter.dispose();
  }
}
