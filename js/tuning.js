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
 * ドット絵の拡大の数値。
 * @type {{ scale: number }}
 */
export const PIXEL = Object.freeze({
  /** 1ドットを論理解像度の何ピクセルで描くか。 */
  scale: 2,
});

/**
 * 画面1枚に映る街のドット数。VIEW × PIXEL.scale = SCREEN（480×2 = 960、270×2 = 540）になる値で書く。
 * @type {{ dotsW: number, dotsH: number }}
 */
export const VIEW = Object.freeze({
  /** 画面1枚の横のドット数。 */
  dotsW: 480,
  /** 画面1枚の縦のドット数。 */
  dotsH: 270,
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

/**
 * 人の絵の見せ方の数値。
 * @type {{ stepDots: number }}
 */
export const PERSON_VIEW = Object.freeze({
  /** 歩きの絵のコマを切り替える歩いた距離（ドット）。この距離を歩くごとに足を開いた形と閉じた形が入れ替わる。 */
  stepDots: 6,
});

/**
 * NPC の人数・歩く速さと、うろつきの数値。
 * @type {{ count: number, walkSpeed: number, restMinMs: number, restMaxMs: number, arriveDots: number, stuckMs: number, maxWalkMs: number, pickTries: number, lineCheckDots: number }}
 */
export const NPC = Object.freeze({
  /** NPC の人数。 */
  count: 20,
  /** NPC の歩く速さ（ドット／秒）。 */
  walkSpeed: 40,
  /** 行き先に着いて止まる時間の最小（ミリ秒）。 */
  restMinMs: 800,
  /** 行き先に着いて止まる時間の最大（ミリ秒）。 */
  restMaxMs: 3000,
  /** 行き先に着いたと見なす距離（ドット。軸ごとの差がこれ以内）。 */
  arriveDots: 2,
  /** 歩きが止められ続けたらあきらめて行き先を選び直すまでの時間（ミリ秒）。 */
  stuckMs: 500,
  /** 1つの行き先に向かって歩き続ける時間の上限（ミリ秒）。超えたら選び直す。 */
  maxWalkMs: 8000,
  /** 行き先を選ぶとき、まっすぐ歩いて通れるものが見つかるまで引き直す回数の上限。 */
  pickTries: 8,
  /** まっすぐ歩いて通れるかを確かめるときの、線の上の確かめる間隔（ドット）。 */
  lineCheckDots: 4,
});

/**
 * 開発モードの人の絵の一覧の並べ方の数値（画面のドット座標。文字の大きさだけ論理座標のピクセル）。
 * 横は動きの9コマ（歩きは2コマ）を colSpacing ごとに並べ、縦は見た目の番号ごとに右向き・左向きの2行を rowSpacing ごとに並べる。
 * 縦に収まる条件：firstFootY + rowSpacing × (looks × 2 − 1) ≤ VIEW.dotsH（looks を 4 にすると最後の行の足元が 298 ドットになり画面の外に出る）。
 * @type {{ looks: number, colSpacing: number, rowSpacing: number, marginLeft: number, firstFootY: number, labelY: number, textSize: number }}
 */
export const GALLERY = Object.freeze({
  /** 並べる見た目の番号の数（番号 0 から 数えて この数だけ並べる）。 */
  looks: 3,
  /** 動きの列の間隔（ドット）。 */
  colSpacing: 48,
  /** 行の間隔（ドット）。人の絵の高さ（32）より少し広くする。 */
  rowSpacing: 34,
  /** 左端の余白（ドット）。 */
  marginLeft: 24,
  /** 最初の行の足元の y（ドット）。 */
  firstFootY: 60,
  /** 動きの名前を描く y（ドット。文字の下端の基準）。 */
  labelY: 24,
  /** 動きの名前の文字の大きさ（論理座標のピクセル）。 */
  textSize: 14,
});
