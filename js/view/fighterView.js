/**
 * 責務: 戦う人の状態（ルール）を読んで、動きに合った人の絵を戦闘の画面の足元の位置に描き、当たり・ガードの印を描く。
 * 状態は読むだけで書き換えない。
 */
import { BATTLE_VIEW } from '../tuning.js';
import { PersonPainter } from './personView.js';

/**
 * 焼き付ける動きの鍵の一覧（js/view/personArt.js の PERSON_POSES の鍵のうち、歩き以外）。
 * @type {readonly string[]}
 */
export const FIGHTER_POSE_KEYS = Object.freeze(['idle', 'attack', 'windup', 'guard', 'flinch', 'winded', 'down']);

/**
 * 動きから絵への表（startup 以外）。鍵は js/rules/fighter.js の FIGHTER_ACTIONS の値の文字列（view は rules を import できないため文字列で持つ。
 * 動きを足すときは js/rules/fighter.js の先頭のコメントの手順でここにも足す）。値は焼き付けた絵の鍵（FIGHTER_POSE_KEYS）。
 * @type {Readonly<Record<string, string>>}
 */
const ACTION_POSES = Object.freeze({
  idle: 'idle',
  recovery: 'attack',
  stun: 'attack',
  guard: 'guard',
  flinch: 'flinch',
  winded: 'winded',
  down: 'down',
});

/**
 * 攻撃の出（startup）の絵の表。鍵は攻撃の名前（js/tuning.js の ATTACKS の鍵）。
 * pose は焼き付けた絵の鍵、pulled が真なら自分の後ろ側へ BATTLE_VIEW.startupPullDots ドットずらして描く（拳を引いた溜め）。
 * 攻撃を足すときは js/tuning.js の先頭のコメントの手順でここにも足す。
 * @type {Readonly<Record<string, { pose: string, pulled: boolean }>>}
 */
const STARTUP_POSES = Object.freeze({
  z: Object.freeze({ pose: 'attack', pulled: true }),
  x: Object.freeze({ pose: 'attack', pulled: true }),
  c: Object.freeze({ pose: 'windup', pulled: false }),
});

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
   * @param {CanvasRenderingContext2D} ctx 描く先
   * @param {import('../rules/fighter.js').Fighter} fighter 戦う人の状態（読むだけ）
   * @param {{ look: number, x: number, facing: string, nowMs: number }} placement look は見た目の番号、x は足元のドット x、facing は 'right' か 'left'、nowMs は試合の経過時間（battle.elapsedMs）
   * @returns {void}
   * @throws {Error} 表に無い動き・攻撃の名前のとき、焼き付けていない見た目の番号のとき
   */
  drawFighter(ctx, fighter, { look, x, facing, nowMs }) {
    const sign = facing === 'right' ? 1 : -1;
    let poseKey;
    let pull = 0;
    if (fighter.action === 'startup') {
      const entry = STARTUP_POSES[fighter.attack];
      if (entry === undefined) throw new Error(`fighterView: 攻撃 '${fighter.attack}' の出の絵がありません`);
      poseKey = entry.pose;
      if (entry.pulled) pull = BATTLE_VIEW.startupPullDots;
    } else {
      poseKey = ACTION_POSES[fighter.action];
      if (poseKey === undefined) throw new Error(`fighterView: 動き '${fighter.action}' の絵がありません`);
    }
    this.painter.drawPose(ctx, look, poseKey, 0, facing, x - sign * pull, BATTLE_VIEW.footY);
    const struck = fighter.struck;
    if (struck !== null && nowMs - struck.atMs < BATTLE_VIEW.markMs) {
      this.drawMark(ctx, struck.kind, x + sign * BATTLE_VIEW.markOffsetX, BATTLE_VIEW.footY - BATTLE_VIEW.markOffsetY);
    }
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
