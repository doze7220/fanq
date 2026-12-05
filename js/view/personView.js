/**
 * 責務: 人の絵の焼き付けを見た目の番号・動き・向きごとに持ち、人の状態から絵を選んで足元の位置に描く。
 * 人の状態（ルール）は読むだけで書き換えない。プレイヤーの目印は体より先に足元へ描き、頭上には描かない（屋根の下辺まで余裕が4ドットしか無いため）。
 */
import { PIXEL, PERSON_VIEW } from '../tuning.js';
import { bakePixelArt } from './pixelArt.js';
import { PERSON_POSES, PLAYER_MARKER, PLAYER_MARKER_PALETTE } from './personArt.js';
import { lookPalette } from './personLooks.js';

/**
 * 焼き付けを、整数の位置（呼ぶ側で丸める）に translate だけで描く。ctx.scale は掛けない。
 * @param {CanvasRenderingContext2D} ctx 描く先
 * @param {{ draw(ctx: CanvasRenderingContext2D): void }} baked 焼き付け
 * @param {number} px 論理座標の x
 * @param {number} py 論理座標の y
 * @returns {void}
 */
function drawBakedAt(ctx, baked, px, py) {
  ctx.save();
  ctx.translate(px, py);
  baked.draw(ctx);
  ctx.restore();
}

/**
 * 焼き付けの表の鍵を作る。
 * @param {number} look 見た目の番号
 * @param {string} poseKey 動きの名前（PERSON_POSES の鍵）
 * @param {number} frame コマ（歩き以外は 0）
 * @param {string} facing 'right' か 'left'
 * @returns {string} 鍵
 */
function bakeKey(look, poseKey, frame, facing) {
  return `${look}:${poseKey}:${frame}:${facing}`;
}

/**
 * 人の描き方。指定の見た目の番号 × 指定の動き × 左右を焼き付けて持ち、人の状態から絵を選んで描く。
 * Engine.start の後（シーンの init）で作り、シーンの destroy で `dispose()` する。
 * 動きの鍵は PERSON_POSES の鍵（歩き 'walk' は2コマ、ほかは1コマ）。
 */
export class PersonPainter {
  /**
   * 焼き付けを作る。
   * @param {number[]} looks 焼き付ける見た目の番号の一覧
   * @param {string[]} poseKeys 焼き付ける動きの鍵の一覧（PERSON_POSES の鍵）
   * @throws {Error} PERSON_POSES に無い鍵のとき
   */
  constructor(looks, poseKeys) {
    /** @type {Map<string, { draw(ctx: CanvasRenderingContext2D): void, dispose(): void }>} 鍵 → 焼き付け */
    this.baked = new Map();
    this.marker = bakePixelArt(PLAYER_MARKER, PLAYER_MARKER_PALETTE);
    const uniqueLooks = [...new Set(looks)];
    for (const look of uniqueLooks) {
      const palette = lookPalette(look);
      for (const poseKey of poseKeys) {
        if (!Object.prototype.hasOwnProperty.call(PERSON_POSES, poseKey)) {
          throw new Error(`personView: 動き '${poseKey}' の絵がありません`);
        }
        const pose = PERSON_POSES[poseKey];
        const frames = Array.isArray(pose) ? pose : [pose];
        frames.forEach((art, frame) => {
          this.baked.set(bakeKey(look, poseKey, frame, 'right'), bakePixelArt(art, palette));
          this.baked.set(bakeKey(look, poseKey, frame, 'left'), bakePixelArt(art, palette, { flip: true }));
        });
      }
    }
  }

  /**
   * 人1人を街のドット座標の足元の位置に描く。moving なら歩きのコマ、止まっていれば待機。
   * 歩きのコマは Math.floor(person.walked / PERSON_VIEW.stepDots) % 2。向きは person.facing。
   * isPlayer なら体より先に足元の目印を、輪の中央が足元の点に合うように描く（向きで変えない）。
   * 人の状態は読むだけ。位置は Math.round した街のドットからカメラを引いて PIXEL.scale を掛ける。
   * @param {CanvasRenderingContext2D} ctx 描く先
   * @param {{ x: number, y: number, facing: string, moving: boolean, walked: number, look: number }} person 人の状態（読むだけ）
   * @param {{ x: number, y: number }} cam カメラの位置（整数ドット）
   * @param {boolean} isPlayer プレイヤーなら真（足元の目印を描く）
   * @returns {void}
   * @throws {Error} 焼き付けていない見た目・動きのとき
   */
  drawPerson(ctx, person, cam, isPlayer) {
    const px = (Math.round(person.x) - cam.x) * PIXEL.scale;
    const py = (Math.round(person.y) - cam.y) * PIXEL.scale;
    if (isPlayer) drawBakedAt(ctx, this.marker, px, py);
    const poseKey = person.moving ? 'walk' : 'idle';
    const frame = person.moving ? Math.floor(person.walked / PERSON_VIEW.stepDots) % 2 : 0;
    drawBakedAt(ctx, this.find(person.look, poseKey, frame, person.facing), px, py);
  }

  /**
   * 一覧のシーン用。画面のドット座標（カメラなし）の足元の位置に、指定の絵を描く。
   * @param {CanvasRenderingContext2D} ctx 描く先
   * @param {number} look 見た目の番号
   * @param {string} poseKey 動きの鍵
   * @param {number} frame コマ（歩き以外は 0）
   * @param {string} facing 'right' か 'left'
   * @param {number} x 画面のドット x（足元の基準）
   * @param {number} y 画面のドット y（足元の基準）
   * @returns {void}
   * @throws {Error} 焼き付けていない見た目・動きのとき
   */
  drawPose(ctx, look, poseKey, frame, facing, x, y) {
    drawBakedAt(ctx, this.find(look, poseKey, frame, facing), Math.round(x) * PIXEL.scale, Math.round(y) * PIXEL.scale);
  }

  /**
   * 焼き付けを引く。無ければ Error を投げる（焼き付けの指定の漏れを止める）。
   * @param {number} look 見た目の番号
   * @param {string} poseKey 動きの鍵
   * @param {number} frame コマ
   * @param {string} facing 向き
   * @returns {{ draw(ctx: CanvasRenderingContext2D): void }} 焼き付け
   * @throws {Error} 無いとき
   */
  find(look, poseKey, frame, facing) {
    const baked = this.baked.get(bakeKey(look, poseKey, frame, facing));
    if (baked === undefined) {
      throw new Error(`personView: 見た目 ${look}・動き '${poseKey}'・コマ ${frame}・向き '${facing}' は焼き付けていません`);
    }
    return baked;
  }

  /**
   * すべての焼き付けを手放す。
   * @returns {void}
   */
  dispose() {
    for (const baked of this.baked.values()) baked.dispose();
    this.baked.clear();
    this.marker.dispose();
  }
}
