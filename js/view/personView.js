/**
 * 責務: 人の絵の焼き付けを見た目の番号・動き・向きごとに持ち、人の状態から絵を選んで足元の位置に描く。
 * 人の状態（ルール）は読むだけで書き換えない。プレイヤーの目印は体より先に足元へ描き、頭上には描かない（屋根の下辺まで余裕が4ドットしか無いため）。
 */
import { PIXEL, PERSON_VIEW } from '../tuning.js';
import { bakePixelArt, drawBakedAt, drawBakedScaled } from './pixelArt.js';
import { billboardPlacement, screenBoxVisible } from './zoomProjection.js';
import { PERSON_POSES, PLAYER_MARKER, PLAYER_MARKER_PALETTE } from './personArt.js';
import { lookPalette } from './personLooks.js';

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
 * 歩きのコマ（0 か 1）を歩いた距離から選ぶ。歩きのコマの選び方はここだけ（poseOf と js/view/fighterView.js が使う）。
 * Math.floor(walked / PERSON_VIEW.stepDots) % 2。
 * @param {number} walked 歩いた距離の合計（ドット）
 * @returns {number} 歩きのコマ（0 か 1）
 */
export function walkFrame(walked) {
  return Math.floor(walked / PERSON_VIEW.stepDots) % 2;
}

/**
 * 人の状態から、ふだんの絵（歩き・待機）を選ぶ（ふつうの描き方とズームの描き方が使う）。殴り合う絵は brawlPose.js が選び、drawPerson の pose で渡す。
 * moving なら歩き 'walk' のコマ walkFrame(walked)、止まっていれば待機 'idle' のコマ 0。
 * 街の上で戦っている人は、呼ぶ側が brawlPose（js/view/brawlPose.js）で選んで drawPerson の pose に渡す（ここでは選ばない）。
 * @param {{ moving: boolean, walked: number }} person 人の状態（読むだけ）
 * @returns {{ poseKey: string, frame: number }} 動きの鍵とコマ
 */
function poseOf(person) {
  return person.moving
    ? { poseKey: 'walk', frame: walkFrame(person.walked) }
    : { poseKey: 'idle', frame: 0 };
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
   * @param {string[]} poseKeys 焼き付ける動きの鍵の一覧（PERSON_POSES の鍵。重なりは除く。重なると焼き付けが上書きされ手放されないため）
   * @param {{ scale?: number }} [options] `scale` は焼き付けと描く位置の倍率（整数。既定は PIXEL.scale）
   * @throws {Error} PERSON_POSES に無い鍵のとき
   */
  constructor(looks, poseKeys, { scale = PIXEL.scale } = {}) {
    /** @type {number} 焼き付けと描く位置の倍率 */
    this.scale = scale;
    /** @type {Map<string, { draw(ctx: CanvasRenderingContext2D): void, dispose(): void }>} 鍵 → 焼き付け */
    this.baked = new Map();
    this.marker = bakePixelArt(PLAYER_MARKER, PLAYER_MARKER_PALETTE, { scale });
    /** @type {{ left: number, top: number, right: number, bottom: number }} 焼き付けたどの絵（目印を含む・左右反転も）も収まる、足元の基準からの広がり（ドット。ズームの画面の外の判定用） */
    this.extent = { left: 0, top: 0, right: 0, bottom: 0 };
    this.growExtent(PLAYER_MARKER);
    const uniqueLooks = [...new Set(looks)];
    const uniquePoseKeys = [...new Set(poseKeys)];
    for (const look of uniqueLooks) {
      const palette = lookPalette(look);
      for (const poseKey of uniquePoseKeys) {
        if (!Object.prototype.hasOwnProperty.call(PERSON_POSES, poseKey)) {
          throw new Error(`personView: 動き '${poseKey}' の絵がありません`);
        }
        const pose = PERSON_POSES[poseKey];
        const frames = Array.isArray(pose) ? pose : [pose];
        frames.forEach((art, frame) => {
          this.growExtent(art);
          this.baked.set(bakeKey(look, poseKey, frame, 'right'), bakePixelArt(art, palette, { scale }));
          this.baked.set(bakeKey(look, poseKey, frame, 'left'), bakePixelArt(art, palette, { flip: true, scale }));
        });
      }
    }
  }

  /**
   * 人1人を街のドット座標の足元の位置に描く。pose が渡されればその絵、無ければ moving なら歩きのコマ、止まっていれば待機。
   * 歩きのコマは walkFrame(person.walked) で選ぶ。向きは person.facing。
   * isPlayer なら体より先に足元の目印を、輪の中央が足元の点に合うように描く（向きで変えない）。
   * 人の状態は読むだけ。位置は Math.round した街のドットからカメラを引いて this.scale を掛ける（drawBakedAt）。
   * @param {CanvasRenderingContext2D} ctx 描く先
   * @param {{ x: number, y: number, facing: string, moving: boolean, walked: number, look: number }} person 人の状態（読むだけ）
   * @param {{ x: number, y: number }} cam カメラの位置（整数ドット）
   * @param {boolean} isPlayer プレイヤーなら真（足元の目印を描く）
   * @param {{ poseKey: string, frame: number }} [pose] 描く絵（街の上で戦っている人に brawlPose で選んだものを渡す。省略は poseOf で選ぶ）
   * @returns {void}
   * @throws {Error} 焼き付けていない見た目・動きのとき
   */
  drawPerson(ctx, person, cam, isPlayer, pose) {
    const options = { cam, scale: this.scale };
    if (isPlayer) drawBakedAt(ctx, this.marker, person.x, person.y, options);
    const { poseKey, frame } = pose === undefined ? poseOf(person) : pose;
    drawBakedAt(ctx, this.find(person.look, poseKey, frame, person.facing), person.x, person.y, options);
  }

  /**
   * 人1人をズームの1コマで描く（ふつうの描き方 drawPerson のズーム版。絵の選び方は poseOf で同じ）。
   * 位置は billboardPlacement（足元を整数ドットにそろえて写す）、倍率は frame.scale（人はつぶさない）。
   * 画面の外（広がりが画面と重ならない）なら描かない。alpha が 0 以下でも描かない。
   * isPlayer なら足元の目印を体より先に描く。目印は地面に描くものなので縦に frame.squash を掛けてつぶし、
   * 透明度に frame.fadeAlpha を掛ける（戦闘の画面には目印が無いので、ズームの終わりで消える）。
   * 人の状態は読むだけ。
   * @param {CanvasRenderingContext2D} ctx 描く先
   * @param {{ x: number, y: number, facing: string, moving: boolean, walked: number, look: number }} person 人の状態（読むだけ）
   * @param {import('./zoomProjection.js').ZoomFrame} frame 1コマのズームの値
   * @param {{ isPlayer?: boolean, alpha?: number }} [options] `isPlayer` はプレイヤーなら真（既定 false）、`alpha` は透明度（既定 1）
   * @returns {void}
   * @throws {Error} 焼き付けていない見た目・動きのとき
   */
  drawPersonZoomed(ctx, person, frame, { isPlayer = false, alpha = 1 } = {}) {
    if (alpha <= 0) return;
    const placement = billboardPlacement(frame, person.x, person.y);
    if (!screenBoxVisible(placement, this.extent)) return;
    const { poseKey, frame: poseFrame } = poseOf(person);
    const baked = this.find(person.look, poseKey, poseFrame, person.facing);
    ctx.save();
    if (isPlayer) {
      const markerAlpha = alpha * frame.fadeAlpha;
      if (markerAlpha > 0) {
        ctx.globalAlpha = markerAlpha;
        drawBakedScaled(ctx, this.marker, placement.x, placement.y, {
          bakeScale: this.scale,
          scaleX: frame.scale,
          scaleY: frame.scale * frame.squash,
        });
      }
    }
    ctx.globalAlpha = alpha;
    drawBakedScaled(ctx, baked, placement.x, placement.y, { bakeScale: this.scale, scaleX: frame.scale });
    ctx.restore();
  }

  /**
   * 絵の広がり（足元の基準からのドット。左右反転しても収まるよう左右は広い方）を this.extent に足す。
   * @param {{ rows: string[], anchor: { x: number, y: number } }} art ドット絵のデータ
   * @returns {void}
   */
  growExtent(art) {
    const w = art.rows[0].length;
    const half = Math.max(art.anchor.x, w - art.anchor.x);
    const e = this.extent;
    e.left = Math.min(e.left, -half);
    e.right = Math.max(e.right, half);
    e.top = Math.min(e.top, -art.anchor.y);
    e.bottom = Math.max(e.bottom, art.rows.length - art.anchor.y);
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
    drawBakedAt(ctx, this.find(look, poseKey, frame, facing), x, y, { scale: this.scale });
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
