/**
 * 責務: 街の上で戦っている人の頭上の HP バーと、当たったときの火花を描く。
 * 戦う人の状態は読むだけで書き換えない。人の絵は描かない（立ち姿のままシーンが描く）。rules を知らない。
 */
import { PIXEL, STREET_FIGHT_VIEW } from '../tuning.js';

/**
 * 火花を出す当たりの種類の文字。`battleHit.js` の戻り値の `kind`（ヒット）と同じ文字列
 * （view は rules を import できないので、ここに同じ文字列を持つ）。ガードは描かない。
 * @type {string}
 */
const KIND_HIT = 'hit';

/**
 * HP バー・火花の色。
 * @type {Readonly<{ barBack: string, barFill: string, barFrame: string, sparkArm: string, sparkCenter: string }>}
 */
const STREET_FIGHT_COLORS = Object.freeze({
  barBack: '#401010',
  barFill: '#3ce05a',
  barFrame: '#101010',
  sparkArm: '#ff9020',
  sparkCenter: '#fff6b0'
});

/**
 * 街の上で戦っている人の頭上に HP バーを、当たった直後なら体の高さに火花を描く。
 * 人の状態・戦う人の状態は読むだけ。屋根に隠れないよう、シーンは屋根の後に呼ぶ。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {{ x: number, y: number }} person 人の状態（街のドット座標の足元。読むだけ）
 * @param {{ hp: number, stats: { maxHp: number }, struck: ({ kind: string, atMs: number }|null) }} fighter 試合の中の戦う人の状態（読むだけ）
 * @param {number} nowMs 試合の経過時間（ミリ秒。`fighter.struck.atMs` と同じ時計）
 * @param {{ x: number, y: number }} cam カメラの位置（整数ドット）
 * @returns {void}
 */
export function drawStreetFighter(ctx, person, fighter, nowMs, cam) {
  const scale = PIXEL.scale;
  const v = STREET_FIGHT_VIEW;
  ctx.save();

  // HP バー（背景・中身・枠）。ドット単位にそろえてから倍率をかける
  const w = v.barWidthDots;
  const h = v.barHeightDots;
  const left = Math.round(person.x - w / 2) - cam.x;
  const top = Math.round(person.y - v.barLiftDots) - h - cam.y;
  const ratio = fighter.stats.maxHp > 0 ? Math.max(0, Math.min(1, fighter.hp / fighter.stats.maxHp)) : 0;
  const fillW = Math.round(w * ratio);
  ctx.fillStyle = STREET_FIGHT_COLORS.barFrame;
  const f = v.barFrameDots;
  ctx.fillRect((left - f) * scale, (top - f) * scale, (w + 2 * f) * scale, (h + 2 * f) * scale);
  ctx.fillStyle = STREET_FIGHT_COLORS.barBack;
  ctx.fillRect(left * scale, top * scale, w * scale, h * scale);
  if (fillW > 0) {
    ctx.fillStyle = STREET_FIGHT_COLORS.barFill;
    ctx.fillRect(left * scale, top * scale, fillW * scale, h * scale);
  }

  // 火花（ヒットだけ。十字に並べた四角）
  const struck = fighter.struck;
  if (struck !== null && struck.kind === KIND_HIT && nowMs - struck.atMs < v.sparkMs) {
    const d = v.sparkDots;
    const cx = Math.round(person.x - d / 2) - cam.x;
    const cy = Math.round(person.y - v.sparkLiftDots - d / 2) - cam.y;
    ctx.fillStyle = STREET_FIGHT_COLORS.sparkArm;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      ctx.fillRect((cx + dx * d) * scale, (cy + dy * d) * scale, d * scale, d * scale);
    }
    ctx.fillStyle = STREET_FIGHT_COLORS.sparkCenter;
    ctx.fillRect(cx * scale, cy * scale, d * scale, d * scale);
  }

  ctx.restore();
}
