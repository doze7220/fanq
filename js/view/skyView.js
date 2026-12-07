/**
 * 責務: 空（時間帯の色の帯・星・太陽か月）を描く。渡された割合（js/rules/daySky.js の skyReading の結果）から色と位置を決めるだけで、時間帯の境目の時刻を数えない。
 * rules を import しない。太陽と月は焼き付け（CanvasCache）を持つ。
 */
import { SCREEN, BATTLE_VIEW, SKY } from '../tuning.js';
import { bakePixelArt, drawBakedAt } from './pixelArt.js';
import { SKY_PALETTE, SUN_ART, MOON_ART } from './skyArt.js';

/**
 * 空の色（数にしたもの）。
 * @typedef {{ r: number, g: number, b: number }} Rgb
 */

/**
 * `'#rrggbb'` を数の色に読む。
 * @param {string} hex `'#rrggbb'` の色
 * @returns {Rgb} 0〜255 の数の色
 */
function parseColor(hex) {
  return {
    r: parseInt(hex.slice(1, 3), 16),
    g: parseInt(hex.slice(3, 5), 16),
    b: parseInt(hex.slice(5, 7), 16),
  };
}

/**
 * 2つの色を直線に混ぜる。
 * @param {Rgb} a t = 0 の色
 * @param {Rgb} b t = 1 の色
 * @param {number} t 0〜1。b の割合
 * @returns {Rgb} 混ぜた色（丸めない）
 */
function mixColor(a, b, t) {
  return {
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t,
  };
}

/**
 * 数の色を Canvas の塗りの色の文字列にする（整数に丸める）。
 * @param {Rgb} c 色
 * @returns {string} `'rgb(r, g, b)'`
 */
function toFill(c) {
  return `rgb(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)})`;
}

/**
 * 小数部分を返す（0 以上 1 未満）。
 * @param {number} v 数
 * @returns {number} 小数部分
 */
function frac(v) {
  return v - Math.floor(v);
}

/**
 * 空の描き方。時間帯の色の帯・星・太陽か月を描く。
 * Engine.start の後（シーンの init）で作り、使い終わったら `dispose()` で焼き付けを手放す。
 * 時間帯の境目の時刻は数えず、`draw` に渡された `reading` だけで色と位置を決める。
 * 位置は画面と `horizonY` だけで決まり、舞台の左右・二人の位置・ズームの進み具合では変わらない。
 * 星の並びは決まった計算（`Math.random` を使わない）なので、毎回同じ並びになる。
 */
export class SkyPainter {
  /**
   * 太陽と月を戦闘の画面のドットの大きさで焼き付け、星の位置と色の表を1回だけ求める。
   * Engine.start の後（シーンの init）で呼ぶ。`SKY.colors` に無い時間帯の値は `draw` で Error になる。
   */
  constructor() {
    /** @private 太陽の焼き付け */
    this.sun = bakePixelArt(SUN_ART, SKY_PALETTE, { scale: BATTLE_VIEW.scale });
    /** @private 月の焼き付け */
    this.moon = bakePixelArt(MOON_ART, SKY_PALETTE, { scale: BATTLE_VIEW.scale });
    const s = BATTLE_VIEW.scale;
    const { count, stepX, stepY, fieldHeight } = SKY.stars;
    /**
     * 星の位置（論理座標のピクセル。`BATTLE_VIEW.scale` の倍数）。
     * @private
     * @type {{ x: number, y: number }[]}
     */
    this.stars = [];
    for (let i = 0; i < count; i++) {
      this.stars.push({
        x: Math.floor((frac((i + 1) * stepX) * SCREEN.width) / s) * s,
        y: Math.floor((frac((i + 1) * stepY) * fieldHeight) / s) * s,
      });
    }
    /**
     * 時間帯ごとの空の色（数にしたもの）。
     * @private
     * @type {Record<string, { top: Rgb, bottom: Rgb }>}
     */
    this.colors = {};
    for (const [period, c] of Object.entries(SKY.colors)) {
      this.colors[period] = { top: parseColor(c.top), bottom: parseColor(c.bottom) };
    }
  }

  /**
   * 時間帯の色の表から色を引く。表に無ければ Error（時間帯の書き足し忘れを早く見つける）。
   * @private
   * @param {string} period 時間帯の値
   * @returns {{ top: Rgb, bottom: Rgb }} 上の色と地平の色
   */
  colorsOf(period) {
    const c = this.colors[period];
    if (c === undefined) {
      throw new Error(`skyView: SKY.colors に時間帯 '${period}' がありません`);
    }
    return c;
  }

  /**
   * 空を描く。描く順は 帯 → 星 → 太陽か月。`ctx` の状態は `save`・`restore` で戻す。
   * 描くのは `untilY` より上を必ず塗る範囲で、`untilY` より下にはみ出してよい
   * （呼ぶ側が、すぐ後に下を地面で塗る）。
   * @param {CanvasRenderingContext2D} ctx 描く先
   * @param {{ from: string, to: string, mix: number, stars: number, sunArc: ?number, moonArc: ?number }} reading
   *   js/rules/daySky.js の skyReading の結果（色が移る2つの時間帯・`to` の割合 0〜1・星の割合 0〜1・太陽か月の弧の進み 0〜1 か null）
   * @param {{ horizonY: number, untilY: number }} options `horizonY` は空の絵の地平（論理座標のピクセル。色の帯の下端・太陽と月の弧の端の基準）、`untilY` は描く下端（この上を必ず塗る）
   * @returns {void}
   */
  draw(ctx, reading, { horizonY, untilY }) {
    const s = BATTLE_VIEW.scale;
    const from = this.colorsOf(reading.from);
    const to = this.colorsOf(reading.to);
    const top = mixColor(from.top, to.top, reading.mix);
    const bottom = mixColor(from.bottom, to.bottom, reading.mix);
    const n = SKY.bandCount;
    ctx.save();
    // 帯（画面の上から地平まで n 等分し、戦闘の画面の1ドットの倍数に丸める。最後は地平ちょうど）
    for (let i = 0; i < n; i++) {
      const y0 = Math.round((horizonY * i) / n / s) * s;
      const y1 = i === n - 1 ? horizonY : Math.round((horizonY * (i + 1)) / n / s) * s;
      const yEnd = Math.min(y1, untilY);
      if (yEnd <= y0) continue;
      ctx.fillStyle = toFill(mixColor(top, bottom, n === 1 ? 0 : i / (n - 1)));
      ctx.fillRect(0, y0, SCREEN.width, yEnd - y0);
    }
    // 地平より下（untilY まで）は地平の色
    if (untilY > horizonY) {
      ctx.fillStyle = toFill(bottom);
      ctx.fillRect(0, Math.max(0, horizonY), SCREEN.width, untilY - Math.max(0, horizonY));
    }
    // 星
    if (reading.stars > 0) {
      const limit = Math.min(untilY, horizonY);
      ctx.globalAlpha = reading.stars;
      ctx.fillStyle = SKY.starColor;
      for (const star of this.stars) {
        if (star.y + s <= limit) ctx.fillRect(star.x, star.y, s, s);
      }
      ctx.globalAlpha = 1;
    }
    // 太陽か月（左の地平の少し下から出て、真ん中で最も高く、右の地平の少し下へ沈む）
    const baked = reading.sunArc !== null ? this.sun : this.moon;
    const p = reading.sunArc !== null ? reading.sunArc : reading.moonArc;
    if (p !== null) {
      const baseY = horizonY + SKY.arcBelowHorizon;
      const topY = Math.min(SKY.arcTopY, horizonY - SKY.arcMinRise);
      const x = SCREEN.width / 2 - SKY.arcHalfWidth * Math.cos(Math.PI * p);
      const y = baseY - (baseY - topY) * Math.sin(Math.PI * p);
      drawBakedAt(ctx, baked, x / s, y / s, { scale: s });
    }
    ctx.restore();
  }

  /**
   * 太陽と月の焼き付けを手放す。シーンの destroy で呼ぶ。
   * @returns {void}
   */
  dispose() {
    this.sun.dispose();
    this.moon.dispose();
  }
}
