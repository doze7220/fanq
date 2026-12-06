/**
 * 責務: 開発モードで人の絵の9種類（歩きは2コマ）を、左右の向きと数人分の色で並べて見せる。
 * 状態は焼き付けを持つ描画の部品だけ。同じキー（DEBUG_KEYS.poseGallery）で閉じる。
 */
import { Engine, Scene } from 'oz';
import { SCREEN, PIXEL, GALLERY } from '../tuning.js';
import { LAYERS } from '../names.js';
import { DEBUG_KEYS } from '../keymap.js';
import { PERSON_POSES } from '../view/personArt.js';
import { PersonPainter } from '../view/personView.js';

/** 画面全体を塗る暗い背景の色。 */
const GALLERY_BACKDROP_COLOR = '#1a1a22';

/** 動きの名前の文字の色。 */
const GALLERY_TEXT_COLOR = '#e8e8e8';

/** 向きの並び（上の行から。右向き・左向き）。 */
const GALLERY_FACINGS = Object.freeze(['right', 'left']);

/**
 * 並べる動きのコマ（左の列から）。poseKey は PERSON_POSES の鍵、frame は歩き以外 0、label は表示する日本語の名前。
 * 種類を足すときは PERSON_POSES と一緒にここへ書き足す（GALLERY.marginLeft + GALLERY.colSpacing × 列数 が画面の幅 VIEW.dotsW に収まること。今は 10 列）。
 * @type {ReadonlyArray<{ poseKey: string, frame: number, label: string }>}
 */
const GALLERY_CELLS = Object.freeze([
  Object.freeze({ poseKey: 'idle', frame: 0, label: '待機' }),
  Object.freeze({ poseKey: 'walk', frame: 0, label: '歩き1' }),
  Object.freeze({ poseKey: 'walk', frame: 1, label: '歩き2' }),
  Object.freeze({ poseKey: 'attack', frame: 0, label: 'ジャブ' }),
  Object.freeze({ poseKey: 'windup', frame: 0, label: '振りかぶり' }),
  Object.freeze({ poseKey: 'straight', frame: 0, label: 'ストレート' }),
  Object.freeze({ poseKey: 'guard', frame: 0, label: 'ガード' }),
  Object.freeze({ poseKey: 'flinch', frame: 0, label: 'のけぞり' }),
  Object.freeze({ poseKey: 'stagger', frame: 0, label: 'よろけ' }),
  Object.freeze({ poseKey: 'down', frame: 0, label: 'ダウン' }),
]);

/** 開発モードの人の絵の一覧のシーン。街のシーンの上に積まれ、画面全体を塗って絵を並べる。 */
export class PoseGalleryScene extends Scene {
  /**
   * 全種類の動き × 並べる見た目の番号を焼き付ける（Engine.start の後のここで作る）。
   * @returns {void}
   */
  init() {
    const looks = Array.from({ length: GALLERY.looks }, (_, look) => look);
    this.personPainter = new PersonPainter(looks, Object.keys(PERSON_POSES));
  }

  /**
   * 一覧のキーを押したら、一覧を閉じて街へ戻る。
   * @param {string} code KeyboardEvent.code
   * @returns {void}
   */
  onKeyDown(code) {
    if (code === DEBUG_KEYS.poseGallery) Engine.popScene();
  }

  /**
   * 主レイヤーに、暗い背景・動きの名前・見た目の番号 × 向きの行の絵を描く。状態は変えない。
   * @param {CanvasRenderingContext2D} ctx 論理座標で描ける描画コンテキスト
   * @param {string} layer 描画対象のレイヤー名
   * @returns {void}
   */
  draw(ctx, layer) {
    if (layer !== LAYERS.main) return;
    ctx.fillStyle = GALLERY_BACKDROP_COLOR;
    ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
    ctx.fillStyle = GALLERY_TEXT_COLOR;
    ctx.font = `${GALLERY.textSize}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    GALLERY_CELLS.forEach((cell, col) => {
      const x = GALLERY.marginLeft + GALLERY.colSpacing * (col + 0.5);
      ctx.fillText(cell.label, x * PIXEL.scale, GALLERY.labelY * PIXEL.scale);
      for (let look = 0; look < GALLERY.looks; look += 1) {
        GALLERY_FACINGS.forEach((facing, side) => {
          const y = GALLERY.firstFootY + GALLERY.rowSpacing * (look * GALLERY_FACINGS.length + side);
          this.personPainter.drawPose(ctx, look, cell.poseKey, cell.frame, facing, x, y);
        });
      }
    });
  }

  /**
   * 焼き付けを手放す。
   * @returns {void}
   */
  destroy() {
    this.personPainter.dispose();
  }
}
