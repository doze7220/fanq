/**
 * @fileoverview 責務: 立て看板のコマの換算（足元から左上への換算と、コマ・反転から立て看板の四隅の位置と画像の読み取り位置を求める）だけを持つ。
 * Three.js を import しない（Node.js のテストで読み込めるように）。
 */

/**
 * コマ（画像の中の範囲）。
 * @typedef {Object} FrameRect
 * @property {number} x 画像の中の左端（0 以上の整数）
 * @property {number} y 画像の中の上端（0 以上の整数）
 * @property {number} width 幅（1 以上の整数）
 * @property {number} height 高さ（1 以上の整数）
 */

/**
 * 立て看板の四隅の位置と画像の読み取り位置。
 * 頂点の順は Three.js の `PlaneGeometry` と同じ左上・右上・左下・右下で、各頂点が (X, Y) または (u, v) の 2 つの数を持つ。
 * @typedef {Object} BillboardQuad
 * @property {number[]} positions 長さ 8。立て看板の中の座標（原点が足元、X は右、Y は上）の (X, Y) を 4 頂点分
 * @property {number[]} uvs 長さ 8。テクスチャの (u, v) を 4 頂点分（v は `flipY: true`、つまり画像の上の行が v = 1 を前提にする）
 */

/**
 * 足元（地図の座標）からコマの左上（地図の座標）を求める。
 * 足元の換算はここだけで書く。2D で同じ絵を描くときは、この式の left・top の位置から幅 × 高さの範囲に描く。
 * 足元の x はコマの横幅の中央（幅が奇数なら中央の画素の左下の角）、足元の y はコマの下端。
 * @param {number} x 足元の地図の x
 * @param {number} y 足元の地図の y
 * @param {number} width コマの幅
 * @param {number} height コマの高さ
 * @returns {{left: number, top: number}} コマの左上の地図の座標（left = x - floor(width / 2)、top = y - height）
 */
export function footToTopLeft(x, y, width, height) {
  return { left: x - Math.floor(width / 2), top: y - height };
}

/**
 * コマと反転から、立て看板の四隅の位置と画像の読み取り位置を求める。
 *
 * 立て看板の中の座標は、原点が足元、X は右、Y は上。コマ全体の左端の X は `footToTopLeft(0, 0, w, h).left`
 * （= -floor(w / 2)）、右端はそこから w、下端 Y は 0、上端 Y は h。
 *
 * コマのうち画像の外にはみ出した部分は描かない（Canvas 2D の `drawImage` が元の範囲を画像に切り詰めるのと同じ）。
 * 描く部分が無ければ null を返す。読み込みに失敗した 1 × 1 の画像でもエラーにならない。
 *
 * 反転しても四隅の位置（コマが占める範囲）は変わらず、u だけが入れ替わる（はみ出しの無いとき）。
 * 2D で反転して描く（translate(left + w, top)・scale(-1, 1)・drawImage(img, fx, fy, w, h, 0, 0, w, h)）のと同じ画素の並びになる。
 *
 * v は、テクスチャの `flipY: true`（画像の上の行が v = 1）を前提にする。
 * @param {number} imageWidth 画像の幅
 * @param {number} imageHeight 画像の高さ
 * @param {FrameRect} frame コマ
 * @param {boolean} flipped 左右を反転するか
 * @returns {BillboardQuad | null} 四隅の位置と読み取り位置。描く部分が無ければ null
 */
export function billboardQuad(imageWidth, imageHeight, frame, flipped) {
  const { x: fx, y: fy, width: w, height: h } = frame;
  const cx0 = Math.max(fx, 0);
  const cx1 = Math.min(fx + w, imageWidth);
  const cy0 = Math.max(fy, 0);
  const cy1 = Math.min(fy + h, imageHeight);
  if (cx1 <= cx0 || cy1 <= cy0) return null;

  const base = footToTopLeft(0, 0, w, h).left;
  const top = h - (cy0 - fy);
  const bottom = h - (cy1 - fy);
  const v0 = 1 - cy0 / imageHeight;
  const v1 = 1 - cy1 / imageHeight;
  const u0 = cx0 / imageWidth;
  const u1 = cx1 / imageWidth;

  let leftX;
  let rightX;
  let leftU;
  let rightU;
  if (flipped) {
    leftX = base + w - (cx1 - fx);
    rightX = base + w - (cx0 - fx);
    leftU = u1;
    rightU = u0;
  } else {
    leftX = base + (cx0 - fx);
    rightX = base + (cx1 - fx);
    leftU = u0;
    rightU = u1;
  }

  return {
    positions: [leftX, top, rightX, top, leftX, bottom, rightX, bottom],
    uvs: [leftU, v0, rightU, v0, leftU, v1, rightU, v1],
  };
}
