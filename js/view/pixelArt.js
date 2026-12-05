/**
 * 責務: ドット絵のデータ（パレット＋文字の並び）を、整数倍で焼き付けた絵（CanvasCache）にする。
 * 描くのは CanvasCache に渡された ctx だけで、Canvas の取得・DOM には触れない。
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
 * ドット絵のデータを、パレットの色で `PIXEL.scale` 倍に焼き付ける。
 * 左右の反転（`flip`）は、描くときの `ctx.scale(-1, 1)` ではなく、焼き付けるときに各行を逆に読んで作る。
 * 描くときに拡大・反転を掛けないと、画像の1画素が画面の1画素に合い、にじまないため
 * （ENGINE_API 25章）。反転すると基準も左右が入れ替わるので、`anchor.x` は `width - anchor.x` に
 * 読み替える（anchor はドットの境目の座標なので、原点で折り返すと width − anchor.x になる。
 * 足元の中央にそろった絵なら、反転しても足元の位置は変わらない）。
 * Engine.start の後（シーンの init）で呼び、使い終わったら `dispose()` する。
 * @param {PixelArt} art ドット絵のデータ（右向き）
 * @param {Palette} palette パレット
 * @param {{ flip?: boolean }} [options] `flip` が真なら左右逆に読む（左向きの絵）
 * @returns {BakedArt} 焼き付け
 */
export function bakePixelArt(art, palette, { flip = false } = {}) {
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
    scale: PIXEL.scale,
  });
}
