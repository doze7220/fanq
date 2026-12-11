/**
 * @fileoverview 責務: 3D の層の公開API Layer3D（地面・立て看板・カメラ・ポインタから地面の座標）の、使える時期の確認と検証の呼び出し
 * （中身は Layer3DArgs.js）、読み込み時の登録、Layer3DView への委譲。操作の物は Layer3DHandles.js が作る。Three.js を import しない。
 */
import { registerLayer3D } from '../../src/Layer3DSlot.js';
import { Layer3DView } from './Layer3DView.js';
import { createBillboardHandle, createGroundHandle } from './Layer3DHandles.js';
import {
  assertBillboardSpec,
  assertCameraMove,
  assertCameraOptions,
  assertColor,
  assertGroundSpec,
  assertImageGroundSpec,
  assertPosition,
  assertTextureSize,
} from './Layer3DArgs.js';

/**
 * attach で渡された 3D の canvas（まだ渡されていなければ null）。
 * @type {HTMLCanvasElement|null}
 */
let attachedCanvas = null;

/**
 * Engine.start が hook.start で作った描画器（hook.start の前は null。null でなければ Engine.start は始まっている）。
 * @type {Layer3DView|null}
 */
let view = null;

/**
 * Engine.start の後（hook.start の後）であることを確かめ、描画器を返す。
 * @param {string} operation エラーの文に入れる操作名
 * @returns {Layer3DView} 描画器
 * @throws {Error} Engine.start の前のとき
 */
function requireView(operation) {
  if (view === null) {
    throw new Error(`[oz] Layer3D.${operation}: Engine.start の前には使えません`);
  }
  return view;
}

/**
 * 3D の層の公開API。import { Layer3D } from 'oz/three' で使う。
 */
export const Layer3D = {
  /**
   * 3D の canvas を渡す。Engine.start の前に1回だけ呼ぶ。
   * @param {HTMLCanvasElement} canvas 3D を描く canvas 要素（大きさ・画素数は Engine が当てる）
   * @returns {void}
   * @throws {Error} canvas でないとき、すでに渡したとき、Engine.start の後のとき
   */
  attach(canvas) {
    if (canvas === null || typeof canvas !== 'object' || typeof canvas.getContext !== 'function') {
      throw new Error('[oz] Layer3D.attach: canvas (canvas 要素) が渡されていません');
    }
    if (view !== null) {
      throw new Error('[oz] Layer3D.attach: Engine.start の後には使えません');
    }
    if (attachedCanvas !== null) {
      throw new Error('[oz] Layer3D.attach: すでに canvas を渡しています');
    }
    attachedCanvas = canvas;
  },

  /**
   * 背景色（地面の外に見える色）を決める。呼ばないときは '#000000'。Engine.start の後（最初のシーンの init の中でもよい）に使える。
   * @param {string} color '#rgb' か '#rrggbb' の色
   * @returns {void}
   * @throws {Error} Engine.start の前のとき、色の形が違うとき
   */
  setBackground(color) {
    const v = requireView('setBackground');
    assertColor('setBackground', color);
    v.setBackground(color);
  },

  /**
   * 単色の地面を1枚足し、操作のための物を返す。Engine.start の後（最初のシーンの init の中でもよい）に使える。
   * 取り除く・動かす操作は無い。
   * @param {{x: number, y: number, width: number, height: number, color: string}} ground
   *   地面の設定。x・y は左上（地図の座標）、width・height は大きさ（正の有限数）、color は '#rgb' か '#rrggbb'
   * @returns {import('./Layer3DHandles.js').Layer3DGroundHandle} 地面の操作のための物（setOpacity・fadeTo・setVisible・opacity・visible）
   * @throws {Error} Engine.start の前のとき、引数が正しくないとき
   */
  addGround(ground) {
    const v = requireView('addGround');
    assertGroundSpec(ground);
    return createGroundHandle(
      v.addGround({ x: ground.x, y: ground.y, width: ground.width, height: ground.height, color: ground.color }),
    );
  },

  /**
   * 画像の地面を1枚足し、操作のための物を返す。Engine.start の後（最初のシーンの init の中でもよい）に使える。
   * 取り除く・動かす操作は無い。
   * 画像の 1 画素 = 地図の 1 単位で、(x, y) から幅 image.width・高さ image.height の範囲を覆う。
   * 確かめる順は、使える時期（Engine.start の後か）→ 引数の形 → テクスチャの大きさ（Layer3DArgs.js の先頭のコメントの決まり）。
   * @param {{x: number, y: number, image: HTMLImageElement|HTMLCanvasElement}} ground
   *   地面の設定。x・y は左上（地図の座標、有限の数値）、image は Assets.image(名前) が返す画像
   * @returns {import('./Layer3DHandles.js').Layer3DGroundHandle} 地面の操作のための物（setOpacity・fadeTo・setVisible・opacity・visible）
   * @throws {Error} Engine.start の前のとき、引数が正しくないとき、画像の大きさがテクスチャの上限を超えるとき
   */
  addImageGround(ground) {
    const v = requireView('addImageGround');
    assertImageGroundSpec(ground);
    assertTextureSize('addImageGround', ground.image, v.maxTextureSize);
    return createGroundHandle(v.addImageGround({ x: ground.x, y: ground.y, image: ground.image }));
  },

  /**
   * 立て看板（常にカメラのほうを向く、画像のコマ1枚）を1枚足し、操作のための物を返す。
   * Engine.start の後（最初のシーンの init の中でもよい）に使える。画像の 1 画素 = 地図の 1 単位で立てる。
   * 足元の換算は Layer3DFrame.js の footToTopLeft（左上 = (x - floor(width / 2), y - height)）。
   * 確かめる順は、使える時期（Engine.start の後か）→ 引数の形 → テクスチャの大きさ（Layer3DArgs.js の先頭のコメントの決まり）。
   * コマは写して渡す。
   * @param {{image: HTMLImageElement|HTMLCanvasElement, frame: {x: number, y: number, width: number, height: number}, x: number, y: number, flipped?: boolean}} billboard
   *   立て看板の設定。image は Assets.image(名前) が返す画像、frame は画像の中のコマ（x・y は 0 以上の整数、width・height は 1 以上の整数）、
   *   x・y は足元（地図の座標、有限の数値）、flipped は左右の反転（省略可、既定 false）
   * @returns {import('./Layer3DHandles.js').Layer3DBillboardHandle}
   *   立て看板の操作のための物（setFrame・setFlipped・setPosition・setOpacity・fadeTo・setVisible・opacity・visible）
   * @throws {Error} Engine.start の前のとき、引数が正しくないとき、画像の大きさがテクスチャの上限を超えるとき
   */
  addBillboard(billboard) {
    const v = requireView('addBillboard');
    assertBillboardSpec(billboard);
    assertTextureSize('addBillboard', billboard.image, v.maxTextureSize);
    const frame = billboard.frame;
    return createBillboardHandle(
      v.addBillboard({
        image: billboard.image,
        frame: { x: frame.x, y: frame.y, width: frame.width, height: frame.height },
        x: billboard.x,
        y: billboard.y,
        flipped: billboard.flipped === true,
      }),
    );
  },

  /**
   * カメラを作り直し、見下ろし（寄る先の点 = 地図の中心、角度 90、倍率 1）から始める。動いている途中なら取りやめる。
   * Engine.start の後（最初のシーンの init の中でもよい）に使える。何度呼んでもよい。呼ばないときは正投影の見下ろし。
   * 確かめる順は、使える時期（Engine.start の後か）→ 引数の形（Layer3DArgs.js の assertCameraOptions）。
   * @param {{projection?: 'orthographic'|'perspective', fov?: number}} [options]
   *   カメラの設定（省略可）。projection は 'orthographic'（省略時）か 'perspective'。
   *   fov は透視投影の縦の画角（度。0 より大きく 180 より小さい。省略時 45）で、projection が 'perspective' のときだけ指定できる
   * @returns {void}
   * @throws {Error} Engine.start の前のとき、引数が正しくないとき
   */
  resetCamera(options) {
    const v = requireView('resetCamera');
    assertCameraOptions(options);
    if (options === undefined) {
      v.resetCamera(undefined, undefined);
    } else {
      v.resetCamera(options.projection, options.fov);
    }
  },

  /**
   * カメラを、寄る先の点・見下ろす角度・倍率へ、時間をかけて動かす（動きはゲームの時間でティックごとに進む）。
   * 動いている途中に呼んだら、その時点の値から動き始める。元に戻すときは、見下ろしの状態を同じ操作で指定する。
   * Engine.start の後（最初のシーンの init の中でもよい）に使える。
   * 確かめる順は、使える時期（Engine.start の後か）→ 引数の形（Layer3DArgs.js の assertCameraMove）。
   * @param {{x: number, y: number, angle: number, zoom: number, duration: number}} move
   *   カメラの動き（すべて必須）。x・y は寄る先の点（地図の座標、有限の数値）、angle は見下ろす角度（度。0 以上 90 以下）、
   *   zoom は見下ろしと比べた倍率（正の有限数）、duration はかかる時間（ミリ秒。0 以上の有限の数値。0 ならすぐ）
   * @returns {void}
   * @throws {Error} Engine.start の前のとき、引数が正しくないとき
   */
  moveCamera(move) {
    const v = requireView('moveCamera');
    assertCameraMove(move);
    v.moveCamera({ x: move.x, y: move.y, angle: move.angle, zoom: move.zoom }, move.duration);
  },

  /**
   * カメラが動いている途中か。duration が 0 の moveCamera の直後と resetCamera の直後は false。
   * Engine.start の後に使える。
   * @returns {boolean} 動いている途中なら true
   * @throws {Error} Engine.start の前のとき
   */
  isCameraMoving() {
    return requireView('isCameraMoving').cameraMoving;
  },

  /**
   * 論理座標の位置に映っている地面（高さ 0 の平面）の地図の座標を求める。呼んだ時点のカメラで求める。
   * Engine.start の後に使える。確かめる順は、使える時期 → 引数（assertPosition）。
   * @param {number} x 論理座標の x（onPointer で届く x と同じ。有限の数値）
   * @param {number} y 論理座標の y（有限の数値）
   * @returns {{x: number, y: number}|null} 地面の地図の座標（呼ぶたびに新しいオブジェクト）。地面の平面が映っていなければ null
   * @throws {Error} Engine.start の前のとき、引数が正しくないとき
   */
  groundAt(x, y) {
    const v = requireView('groundAt');
    assertPosition('groundAt', x, y);
    return v.groundAt(x, y);
  },
};

// 読み込み時の登録。Engine.start が lockLayer3D で受け取る口（Layer3DHook。型は oz/src/Layer3DSlot.js）。
registerLayer3D({
  /**
   * 渡された 3D の canvas を返す（Engine.start が1回読む）。
   * @returns {HTMLCanvasElement|null} attach で渡された canvas（未指定なら null）
   */
  getCanvas() {
    return attachedCanvas;
  },

  /**
   * 描画器を作る（Engine.start が、検証の後・Screen を作る前に1回呼ぶ）。WebGL が使えなければ例外を投げる。
   * @param {number} width 論理解像度の幅
   * @param {number} height 論理解像度の高さ
   * @returns {void}
   */
  start(width, height) {
    view = new Layer3DView(attachedCanvas, width, height);
  },

  /**
   * 3D の層の動き（カメラ・不透明度）を進める（GameLoop が固定ティックごとに、Scenes.update の前に呼ぶ）。
   * @param {number} dt 1ティックの長さ（ミリ秒。timeScale の影響を受けない）
   * @returns {void}
   */
  tick(dt) {
    view.tick(dt);
  },

  /**
   * 3D の層を描く（GameLoop が毎フレーム、更新の後・2D の描画の前に呼ぶ）。
   * time は使わない（口の形を 2D の draw とそろえて受け取る。動きは tick で進める）。
   * @param {object} time 2D の draw に渡すのと同じ時間の値
   * @returns {void}
   */
  render(time) {
    view.render();
  },
});
