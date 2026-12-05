/**
 * 責務: 調整用の数値（画面の大きさ・文字の大きさなど、遊びながら変える値）の置き場。
 * 調整用の数値はここだけに書く。何も import しない。
 */

/**
 * 画面の論理解像度（ピクセル）。Engine.start の width・height に渡す。
 * @type {{ width: number, height: number }}
 */
export const SCREEN = Object.freeze({
  /** 論理解像度の幅。 */
  width: 960,
  /** 論理解像度の高さ。 */
  height: 540,
});

/**
 * 起動直後の仮のシーンの見た目の数値。
 * @type {{ titleFontPx: number }}
 */
export const BOOT = Object.freeze({
  /** 題名の文字の大きさ（ピクセル）。 */
  titleFontPx: 32,
});

/**
 * 街の地図の数値。
 * @type {{ tileDots: number }}
 */
export const TOWN = Object.freeze({
  /** 地図の1マスの一辺（ドット）。 */
  tileDots: 16,
});
