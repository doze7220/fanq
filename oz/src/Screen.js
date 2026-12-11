/**
 * @fileoverview 責務: 論理解像度の保持、縦横比を保った（または整数倍の）表示サイズと画素数の調整（上限 2 は整数倍では当てない）、
 * 下に重ねる canvas への同じ値の適用、画面座標から論理座標への変換（ホイールの回した量の長さへの換算を含む）を担う。
 * ctx の操作、描画、入力の配信は行わない。他のエンジンモジュールを import しない。
 */

/**
 * 画素密度（devicePixelRatio）の上限。画素数が増えすぎて重くならないようにするエンジンの仕様。整数倍の表示では当てない。
 * @type {number}
 */
const MAX_PIXEL_RATIO = 2;

/**
 * 整数倍の倍率を求めるときに足す微小量。ちょうど整数倍の大きさのとき、浮動小数の誤差で倍率が1つ小さくならないようにする。
 * @type {number}
 */
const INTEGER_SCALE_EPSILON = 1e-9;

/**
 * 行の単位（deltaMode 1）のホイールの1行を何 CSS 画素とみなすか。エンジンの仕様。
 * @type {number}
 */
const WHEEL_LINE_CSS_PX = 40;

/**
 * 論理解像度を保持し、表示サイズと Canvas の画素数をウィンドウと画素密度に合わせ、画面座標を論理座標へ変換する。
 * 表示の大きさと画素数はこのファイルだけが求める（3D の層を含め、ほかで canvas の大きさ・画素数を求めて書かない）。
 */
export class Screen {
  /**
   * @param {HTMLCanvasElement} canvas 利用側から渡された canvas。
   * @param {number} width 論理解像度の幅（正の有限数）。
   * @param {number} height 論理解像度の高さ（正の有限数）。
   * @param {{integerScale?: boolean, backCanvas?: (HTMLCanvasElement|null)}} [options] 省略・空なら既定の収め方（integerScale: false、backCanvas なし）。
   *   integerScale: true なら整数倍で表示する（収まる最大の整数倍。1倍も収まらないときは既定の収め方）。
   *   backCanvas: 下に重ねる canvas（3D の層）。canvas と同じ表示の大きさ・画素数を当てる。入力の座標変換には使わない。
   */
  constructor(canvas, width, height, { integerScale = false, backCanvas = null } = {}) {
    /** @private */
    this._canvas = canvas;
    /** @private */
    this._width = width;
    /** @private */
    this._height = height;
    /** @private */
    this._integerScale = integerScale;
    /** @private */
    this._backCanvas = backCanvas;

    this._fit();
    window.addEventListener('resize', () => this._fit());
  }

  /**
   * Pointer Events の clientX / clientY を論理座標へ変換する。呼ぶたびに矩形を取り、範囲外の値は丸めない。
   * @param {number} clientX ビューポート基準の X 座標。
   * @param {number} clientY ビューポート基準の Y 座標。
   * @returns {{x: number, y: number}} 論理座標。
   */
  toLogical(clientX, clientY) {
    const rect = this._canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) * this._width) / rect.width,
      y: ((clientY - rect.top) * this._height) / rect.height,
    };
  }

  /**
   * ホイールの回した量（縦）を論理座標の長さへ換算する。画素・行の単位では呼ぶたびに矩形を取り（ページの単位は矩形を使わない）、丸めない。状態は変えない。
   * deltaMode は WheelEvent.DOM_DELTA_PIXEL = 0・DOM_DELTA_LINE = 1・DOM_DELTA_PAGE = 2 に当たる（Node に定数が無いので数値で比べる）。
   * - 2（ページ）: deltaY × 論理解像度の高さ（1ページ = 論理解像度の高さ）。
   * - 1（行）: deltaY × WHEEL_LINE_CSS_PX × 論理解像度の高さ ÷ 表示の高さ（1行 = 40 CSS 画素）。
   * - それ以外（0 = 画素、知らない値）: deltaY × 論理解像度の高さ ÷ 表示の高さ（toLogical の y と同じ倍率）。
   * 0 や有限でない値を弾くのは呼ぶ側。
   * @param {number} deltaY WheelEvent.deltaY。
   * @param {number} deltaMode WheelEvent.deltaMode。
   * @returns {number} 論理座標の長さ（正で下）。
   */
  toLogicalWheelDelta(deltaY, deltaMode) {
    if (deltaMode === 2) return deltaY * this._height;
    const rect = this._canvas.getBoundingClientRect();
    if (deltaMode === 1) return (deltaY * WHEEL_LINE_CSS_PX * this._height) / rect.height;
    return (deltaY * this._height) / rect.height;
  }

  /**
   * 表示サイズと画素数を求めて canvas（と backCanvas）に当てる。
   * 1. 画素密度 density = devicePixelRatio（正の有限数でなければ 1。ここでは上限を当てない）。
   * 2. integerScale が真なら n = floor(min(innerWidth × density ÷ width, innerHeight × density ÷ height) + INTEGER_SCALE_EPSILON)。
   *    n が 1 以上なら、画素数 = round(論理解像度 × n)（最小 1。論理解像度が整数でないときは四捨五入）、
   *    表示サイズ = 画素数 ÷ density（px）とし、画素密度の上限 MAX_PIXEL_RATIO は当てない。
   * 3. それ以外（integerScale が偽、または n が 1 未満＝1倍も収まらない）は、縦横比を保ってウィンドウに収まる最大の表示サイズ
   *    （切り捨て）とし、画素数 = 表示サイズ × min(density, MAX_PIXEL_RATIO) の四捨五入（最小 1）。
   * @private
   * @returns {void}
   */
  _fit() {
    const dpr = window.devicePixelRatio;
    const density = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;

    if (this._integerScale) {
      const n = Math.floor(
        Math.min((window.innerWidth * density) / this._width, (window.innerHeight * density) / this._height) +
          INTEGER_SCALE_EPSILON,
      );
      if (n >= 1) {
        const pixelWidth = Math.max(1, Math.round(this._width * n));
        const pixelHeight = Math.max(1, Math.round(this._height * n));
        this._apply(pixelWidth / density, pixelHeight / density, pixelWidth, pixelHeight);
        return;
      }
    }

    const scale = Math.min(window.innerWidth / this._width, window.innerHeight / this._height);
    const cssWidth = Math.floor(this._width * scale);
    const cssHeight = Math.floor(this._height * scale);
    const ratio = Math.min(density, MAX_PIXEL_RATIO);
    const pixelWidth = Math.max(1, Math.round(cssWidth * ratio));
    const pixelHeight = Math.max(1, Math.round(cssHeight * ratio));
    this._apply(cssWidth, cssHeight, pixelWidth, pixelHeight);
  }

  /**
   * 求めた表示サイズと画素数を canvas と（あれば）backCanvas の両方に当てる。
   * style は毎回代入し、画素数の代入は ctx の状態を初期化するため、値が違うときだけ行う。
   * @private
   * @param {number} cssWidth 表示の幅（CSS px）。
   * @param {number} cssHeight 表示の高さ（CSS px）。
   * @param {number} pixelWidth 画素数の幅。
   * @param {number} pixelHeight 画素数の高さ。
   * @returns {void}
   */
  _apply(cssWidth, cssHeight, pixelWidth, pixelHeight) {
    const targets = this._backCanvas ? [this._canvas, this._backCanvas] : [this._canvas];
    for (const target of targets) {
      target.style.width = `${cssWidth}px`;
      target.style.height = `${cssHeight}px`;
      if (target.width !== pixelWidth) target.width = pixelWidth;
      if (target.height !== pixelHeight) target.height = pixelHeight;
    }
  }
}
