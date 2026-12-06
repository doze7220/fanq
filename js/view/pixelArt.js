/**
 * 責務: ドット絵のデータ（パレット＋文字の並び）を整数倍で焼き付けた絵（CanvasCache）にし、焼き付けをドット単位にそろえた位置に描く。
 * 倍率を変えて画面の位置に描く口（ズーム用）も持つ。描くのは CanvasCache に渡された ctx だけで、Canvas の取得・DOM には触れない。
 */
import { CanvasCache } from 'oz';
import { PIXEL } from '../tuning.js';

/**
 * ドット絵のデータ。`rows` は同じ長さの文字列の並び（1文字が1ドット）で、`'.'` は透明。
 * 色は別に渡すパレットで決める。`anchor` は描く位置の基準のドット
 * （人・置き物・壁は足元の中央の下端、タイルは左上 0,0）。データには右向きの絵だけを書く。
 * @typedef {{ rows: string[], anchor: { x: number, y: number } }} PixelArt
 */

/**
 * パレット。文字 → 色（`'#rrggbb'`）。`'.'`（透明）は書かない。
 * @typedef {Record<string, string>} Palette
 */

/**
 * 焼き付け。`draw(ctx)` で、`anchor` が ctx の原点に合う位置に描く（呼ぶ側は `scale` を掛けない）。
 * @typedef {{ draw(ctx: CanvasRenderingContext2D): void, dispose(): void }} BakedArt
 */

/**
 * ドット絵のデータを検証する。行の長さがそろわない・パレットに無い文字（'.' を除く）があれば Error を投げる。
 * @param {PixelArt} art ドット絵のデータ
 * @param {Palette} palette パレット
 * @returns {void}
 */
function validateArt(art, palette) {
  const { rows } = art;
  if (rows.length === 0 || rows[0].length === 0) {
    throw new Error('pixelArt: rows が空です');
  }
  const w = rows[0].length;
  for (let y = 0; y < rows.length; y++) {
    if (rows[y].length !== w) {
      throw new Error(`pixelArt: 行 ${y} の長さ ${rows[y].length} が先頭行の長さ ${w} と違います`);
    }
    for (const ch of rows[y]) {
      if (ch !== '.' && !Object.prototype.hasOwnProperty.call(palette, ch)) {
        throw new Error(`pixelArt: パレットに無い文字 '${ch}'（行 ${y}）があります`);
      }
    }
  }
}

/**
 * カメラなしの位置（画面のドット座標をそのまま使うとき）。
 * @type {Readonly<{ x: number, y: number }>}
 */
export const NO_CAMERA = Object.freeze({ x: 0, y: 0 });

/**
 * 焼き付けを、ドット座標 (x, y) を四捨五入して整数ドットにそろえ、カメラの位置を引いて `scale` を掛けた
 * ピクセルの位置に、translate だけで描く（ctx.scale は掛けない）。
 * `scale` は焼き付けたときの倍率と同じものを渡すこと（違う倍率を渡すと位置がずれる）。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {{ draw(ctx: CanvasRenderingContext2D): void }} baked 焼き付け
 * @param {number} x 描く位置のドット x
 * @param {number} y 描く位置のドット y
 * @param {{ cam?: { x: number, y: number }, scale?: number }} [options] `cam` はカメラの位置（整数ドット、既定は NO_CAMERA）、`scale` は焼き付けの倍率（既定は PIXEL.scale）
 * @returns {void}
 */
export function drawBakedAt(ctx, baked, x, y, { cam = NO_CAMERA, scale = PIXEL.scale } = {}) {
  ctx.save();
  ctx.translate((Math.round(x) - cam.x) * scale, (Math.round(y) - cam.y) * scale);
  baked.draw(ctx);
  ctx.restore();
}

/**
 * 焼き付けを、倍率（横・縦）を変えて画面の位置に描く（ズーム用）。
 * 位置 `screenX`・`screenY` は論理座標のピクセルで、`Math.round` してから translate する。
 * `scaleX`・`scaleY` は 1 ドットあたりの論理座標のピクセル（`scaleY` の既定は `scaleX`）、
 * `bakeScale` は焼き付けたときの倍率（既定は PIXEL.scale）で、`scale(scaleX / bakeScale, scaleY / bakeScale)` を掛ける。
 * 拡大して描くので、にじまないよう画像の補間を切る（`imageSmoothingEnabled = false`。ENGINE_API 25章）。
 * `scaleX === bakeScale` で `scaleY` も同じなら、`drawBakedAt` と同じ位置・大きさになる。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {{ draw(ctx: CanvasRenderingContext2D): void }} baked 焼き付け
 * @param {number} screenX 基準（足元など）の画面の位置 x（論理座標のピクセル）
 * @param {number} screenY 基準の画面の位置 y（論理座標のピクセル）
 * @param {{ bakeScale?: number, scaleX: number, scaleY?: number }} options `bakeScale` は焼き付けの倍率、`scaleX`・`scaleY` は横・縦の 1 ドットあたりのピクセル
 * @returns {void}
 */
export function drawBakedScaled(ctx, baked, screenX, screenY, { bakeScale = PIXEL.scale, scaleX, scaleY = scaleX }) {
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(screenX), Math.round(screenY));
  ctx.scale(scaleX / bakeScale, scaleY / bakeScale);
  baked.draw(ctx);
  ctx.restore();
}

/**
 * ドット絵のデータを、パレットの色で `scale`（既定は `PIXEL.scale`）倍に焼き付ける。
 * 左右の反転（`flip`）は、描くときの `ctx.scale(-1, 1)` ではなく、焼き付けるときに各行を逆に読んで作る。
 * 描くときに拡大・反転を掛けないと、画像の1画素が画面の1画素に合い、にじまないため
 * （ENGINE_API 25章）。反転すると基準も左右が入れ替わるので、`anchor.x` は `width - anchor.x` に
 * 読み替える（anchor はドットの境目の座標なので、原点で折り返すと width − anchor.x になる。
 * 足元の中央にそろった絵なら、反転しても足元の位置は変わらない）。
 * Engine.start の後（シーンの init）で呼び、使い終わったら `dispose()` する。
 * @param {PixelArt} art ドット絵のデータ（右向き）
 * @param {Palette} palette パレット
 * @param {{ flip?: boolean, scale?: number }} [options] `flip` が真なら左右逆に読む（左向きの絵）、`scale` は焼き付けの倍率（整数。描くときの `drawBakedAt` に同じ値を渡す）
 * @returns {BakedArt} 焼き付け
 */
export function bakePixelArt(art, palette, { flip = false, scale = PIXEL.scale } = {}) {
  validateArt(art, palette);
  const h = art.rows.length;
  const w = art.rows[0].length;
  const rows = flip ? art.rows.map((r) => [...r].reverse().join('')) : art.rows;
  const ax = flip ? w - art.anchor.x : art.anchor.x;
  const ay = art.anchor.y;
  const source = (ctx) => {
    for (let y = 0; y < h; y++) {
      const row = rows[y];
      let x = 0;
      while (x < w) {
        const ch = row[x];
        if (ch === '.') {
          x++;
          continue;
        }
        let end = x + 1;
        while (end < w && row[end] === ch) end++;
        ctx.fillStyle = palette[ch];
        ctx.fillRect(x - ax, y - ay, end - x, 1);
        x = end;
      }
    }
  };
  return CanvasCache.create(source, {
    bounds: { minX: -ax, minY: -ay, maxX: w - ax, maxY: h - ay },
    scale,
  });
}
