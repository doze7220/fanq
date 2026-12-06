/**
 * 責務: 人の頭上に出すコインと断った印のドット絵のデータと焼き付けを持ち、人の位置の頭上に描く。
 * 人の状態は読むだけで書き換えない。どちらを描くかはシーンが決める（このファイルは rules を知らない）。
 */
import { COIN_VIEW, PIXEL } from '../tuning.js';
import { bakePixelArt, drawBakedAt } from './pixelArt.js';

/**
 * 頭上のコインのドット絵（7x7、黄色の丸。anchor は下端の中央）。色は COIN_MARK_PALETTE。
 * @type {Readonly<{rows: string[], anchor: {x: number, y: number}}>}
 */
export const COIN_MARK = Object.freeze({
  rows: [
    '..ooo..',
    '.oyyyo.',
    'oywyyyo',
    'oyyyyyo',
    'oyyyyyo',
    '.oyyyo.',
    '..ooo..'
  ],
  anchor: { x: 3, y: 7 }
});

/**
 * COIN_MARK 用のパレット。文字 → 色（'#rrggbb'）。o 輪郭、y 金、w ハイライト。
 * @type {Readonly<Record<string, string>>}
 */
export const COIN_MARK_PALETTE = Object.freeze({
  o: '#8a5a00',
  y: '#ffd400',
  w: '#fff6b0'
});

/**
 * 断った印のドット絵（7x7、赤い ×。anchor は下端の中央）。色は REFUSE_MARK_PALETTE。
 * @type {Readonly<{rows: string[], anchor: {x: number, y: number}}>}
 */
export const REFUSE_MARK = Object.freeze({
  rows: [
    'rr...rr',
    'rrr.rrr',
    '.rrrrr.',
    '..rrr..',
    '.rrrrr.',
    'rrr.rrr',
    'rr...rr'
  ],
  anchor: { x: 3, y: 7 }
});

/**
 * REFUSE_MARK 用のパレット。文字 → 色（'#rrggbb'）。r 赤。
 * @type {Readonly<Record<string, string>>}
 */
export const REFUSE_MARK_PALETTE = Object.freeze({
  r: '#e02828'
});

/**
 * 頭上の印の描き方。コインと断った印を焼き付けて持ち、人の位置の頭上に描く。
 * Engine.start の後（シーンの init）で作り、シーンの destroy で `dispose()` する。
 * 人の頭上の高さは COIN_VIEW.markLiftDots。屋根に隠れないよう、シーンは屋根の後に呼ぶ。
 */
export class CoinMarkPainter {
  /**
   * 2つの印を焼き付ける。
   * @param {{ scale?: number }} [options] `scale` は焼き付けと描く位置の倍率（整数。既定は PIXEL.scale）
   */
  constructor({ scale = PIXEL.scale } = {}) {
    /** @type {number} 焼き付けと描く位置の倍率 */
    this.scale = scale;
    /** @type {{ draw(ctx: CanvasRenderingContext2D): void, dispose(): void }} コインの焼き付け */
    this.coin = bakePixelArt(COIN_MARK, COIN_MARK_PALETTE, { scale });
    /** @type {{ draw(ctx: CanvasRenderingContext2D): void, dispose(): void }} 断った印の焼き付け */
    this.refuse = bakePixelArt(REFUSE_MARK, REFUSE_MARK_PALETTE, { scale });
  }

  /**
   * 人の頭上にコインを描く。人の状態は読むだけ。
   * @param {CanvasRenderingContext2D} ctx 描く先
   * @param {{ x: number, y: number }} person 人の状態（街のドット座標の足元。読むだけ）
   * @param {{ x: number, y: number }} cam カメラの位置（整数ドット）
   * @returns {void}
   */
  drawCoin(ctx, person, cam) {
    drawBakedAt(ctx, this.coin, person.x, person.y - COIN_VIEW.markLiftDots, { cam, scale: this.scale });
  }

  /**
   * 人の頭上に断った印を描く。人の状態は読むだけ。
   * @param {CanvasRenderingContext2D} ctx 描く先
   * @param {{ x: number, y: number }} person 人の状態（街のドット座標の足元。読むだけ）
   * @param {{ x: number, y: number }} cam カメラの位置（整数ドット）
   * @returns {void}
   */
  drawRefuse(ctx, person, cam) {
    drawBakedAt(ctx, this.refuse, person.x, person.y - COIN_VIEW.markLiftDots, { cam, scale: this.scale });
  }

  /**
   * 2つの焼き付けを手放す。シーンの destroy で呼ぶ。
   * @returns {void}
   */
  dispose() {
    this.coin.dispose();
    this.refuse.dispose();
  }
}
