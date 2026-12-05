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

/**
 * 人（プレイヤー・NPC）の足元の数値と、プレイヤーの歩く速さ。
 * @type {{ footHalfWidth: number, footHeight: number, walkSpeed: number }}
 */
export const PERSON = Object.freeze({
  /** 足元の四角の横幅の半分（ドット）。足元の点から左右にこれだけ広がる。 */
  footHalfWidth: 5,
  /** 足元の四角の高さ（ドット）。足元の点から上にこれだけ広がる。 */
  footHeight: 4,
  /** プレイヤーの歩く速さ（ドット／秒）。 */
  walkSpeed: 72,
});
