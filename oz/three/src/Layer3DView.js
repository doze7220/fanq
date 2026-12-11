/**
 * @fileoverview 責務: Three.js の描画器とシーンの作成・保持、背景色、地面（単色・画像）・立て看板の組み立て（地面の置いた順の番号）、描画先を通した描画、
 * tick（カメラと見え方の動きを進める）。カメラは Layer3DCamera へ委譲する。canvas の大きさ・style は書かない（表示の大きさと画素数は Screen だけが求める）。
 */
import { Scene, WebGLRenderer } from 'three';
import { Layer3DCamera } from './Layer3DCamera.js';
import { applyRendererColorSettings, toColor } from './Layer3DColor.js';
import { createGround, createImageGround } from './Layer3DGround.js';
import { Layer3DBillboards } from './Layer3DBillboards.js';
import { Layer3DLook } from './Layer3DLook.js';
import { Layer3DMaterials } from './Layer3DMaterials.js';
import { Layer3DPixelTarget } from './Layer3DPixelTarget.js';

/**
 * 背景色の既定（Layer3D.setBackground を呼ばないときの色）。
 * @type {string}
 */
export const DEFAULT_BACKGROUND = '#000000';

/**
 * 3D の層の描画器。Three.js の描画器・シーン・作り直せて動かせるカメラ（Layer3DCamera。初めは正投影の見下ろし）・論理解像度の描画先を持ち、毎フレーム描画先に描いて canvas の今の画素数へ写す。
 * canvas の大きさ・style は Screen が当てたものを読むだけで、setSize・setPixelRatio を呼ばない
 * （setSize は canvas の width・height と style を書き換え、Screen の値とぶつかるため）。画素の倍率は既定の 1 のまま使う。
 * 時間を自分で取得せず、ループも持たない（呼ぶのは GameLoop だけ）。
 */
export class Layer3DView {
  /**
   * 描画器・シーン・カメラ（初めは正投影の見下ろし）を作る。
   * WebGL（WebGL 2）のコンテキストを作れないときは、Three.js の例外を cause に入れて Error を投げる（黙って 2D だけにしない）。
   * @param {HTMLCanvasElement} canvas 3D の canvas（大きさは Screen が当てる）
   * @param {number} width 論理解像度の幅
   * @param {number} height 論理解像度の高さ
   * @throws {Error} WebGL が使えないとき
   */
  constructor(canvas, width, height) {
    try {
      this._renderer = new WebGLRenderer({ canvas, antialias: false });
    } catch (cause) {
      throw new Error(
        '[oz] Engine.start: WebGL が使えないため 3D の層を作れません（ブラウザか端末が WebGL 2 に対応していないか、無効になっています）',
        { cause },
      );
    }
    applyRendererColorSettings(this._renderer);
    this._canvas = canvas;
    this._scene = new Scene();
    this._scene.background = toColor(DEFAULT_BACKGROUND);
    this._camera = new Layer3DCamera(width, height);
    this._materials = new Layer3DMaterials();
    this._target = new Layer3DPixelTarget(width, height);
    this._billboards = new Layer3DBillboards();
    /** 置いた地面の数。次の地面の renderOrder（置いた順の番号）になる。 */
    this._groundCount = 0;
    /** @type {Layer3DLook[]} 置いたすべての地面・立て看板の見え方（tick で動きを進める） */
    this._looks = [];
  }

  /**
   * 背景色（地面の外に見える色）を変える。色の形の検証は呼び出し側（Layer3D）が済ませている前提。
   * @param {string} color '#rgb' か '#rrggbb' の色
   * @returns {void}
   */
  setBackground(color) {
    this._scene.background = toColor(color);
  }

  /**
   * 単色の地面を1枚足す。引数の検証は呼び出し側（Layer3D）が済ませている前提。
   * 置いた順の番号を renderOrder に振るので、後から置いた地面が上に重なる（深さは使わない）。
   * @param {import('./Layer3DGround.js').GroundSpec} ground 地面の設定
   * @returns {Layer3DLook} 足した地面の見え方（不透明度・隠す）
   */
  addGround(ground) {
    const mesh = createGround(ground, this._materials.colorMaterial(ground.color));
    mesh.renderOrder = this._groundCount++;
    this._scene.add(mesh);
    const look = new Layer3DLook(mesh);
    this._looks.push(look);
    return look;
  }

  /**
   * 画像の地面を1枚足す。引数の検証は呼び出し側（Layer3D）が済ませている前提。
   * 単色の地面と同じ番号（_groundCount）を renderOrder に振るので、単色と画像が混ざっても置いた順で重なる。
   * 材質は地面ごとに新しく作り、同じ画像のテクスチャだけを共有する（不透明度を地面ごとに変えるため）。
   * @param {import('./Layer3DGround.js').ImageGroundSpec} ground 画像の地面の設定
   * @returns {Layer3DLook} 足した地面の見え方（不透明度・隠す）
   */
  addImageGround(ground) {
    const mesh = createImageGround(ground, this._materials.imageMaterial(ground.image));
    mesh.renderOrder = this._groundCount++;
    this._scene.add(mesh);
    const look = new Layer3DLook(mesh);
    this._looks.push(look);
    return look;
  }

  /**
   * 立て看板を1枚足し、操作のための物（Layer3DBillboard）を返す。引数の検証は呼び出し側（Layer3D）が済ませている前提。
   * 材質は立て看板ごとに新しく作り、同じ画像のテクスチャだけを共有する。描く順の番号（renderOrder）は render が毎フレーム振り直す。
   * 立て看板の見え方（billboard.look）も tick の対象に足す。
   * @param {import('./Layer3DBillboard.js').BillboardSpec} spec 立て看板の設定
   * @returns {import('./Layer3DBillboard.js').Layer3DBillboard} 足した立て看板
   */
  addBillboard(spec) {
    const billboard = this._billboards.add(spec, this._materials.imageMaterial(spec.image));
    this._scene.add(billboard.mesh);
    this._looks.push(billboard.look);
    return billboard;
  }

  /**
   * 固定ティックごとに呼ぶ。カメラの動きと、置いたすべての地面・立て看板の不透明度の動きを、渡された時間だけ進める（動いていない物はすぐ戻る）。
   * 呼ぶのは GameLoop の側（3D の層の口）で、render の中では呼ばない。
   * @param {number} dt 1ティックの長さ（ミリ秒）
   * @returns {void}
   */
  tick(dt) {
    this._camera.advance(dt);
    for (const look of this._looks) look.advance(dt);
  }

  /**
   * カメラを作り直し、見下ろしの状態から始める（動いている途中なら取りやめる）。引数の検証は呼び出し側が済ませている前提。
   * @param {string} [projection] 投影の名前。undefined なら正投影
   * @param {number} [fov] 透視投影の縦の画角（度）。undefined なら既定
   * @returns {void}
   */
  resetCamera(projection, fov) {
    this._camera.reset(projection, fov);
  }

  /**
   * カメラを目標の状態へ動かし始める（duration が 0 ならこの場で）。引数の検証は呼び出し側が済ませている前提。
   * @param {{x: number, y: number, angle: number, zoom: number}} target 目標の状態
   * @param {number} duration かかる時間（ミリ秒。0 以上）
   * @returns {void}
   */
  moveCamera(target, duration) {
    this._camera.moveTo(target, duration);
  }

  /**
   * カメラが動いている途中か。
   * @returns {boolean}
   */
  get cameraMoving() {
    return this._camera.moving;
  }

  /**
   * 論理座標の位置に映っている地面の地図の座標を求める（今のカメラで）。引数の検証は呼び出し側が済ませている前提。
   * @param {number} x 論理座標の x
   * @param {number} y 論理座標の y
   * @returns {{x: number, y: number}|null} 地面の地図の座標。映っていなければ null
   */
  groundAt(x, y) {
    return this._camera.groundAt(x, y);
  }

  /**
   * この端末で使えるテクスチャの大きさの上限（画素）。Three.js は上限を超える画像を黙って縮めるので、呼び出し側が先に確かめる。
   * @returns {number} 上限（幅・高さそれぞれ）
   */
  get maxTextureSize() {
    return this._renderer.capabilities.maxTextureSize;
  }

  /**
   * 描く。シーンを論理解像度の描画先に描き、描画先を canvas の今の画素数いっぱいに最も近い画素で写す。
   * カメラの写す範囲は論理解像度を基準に決まるので、画素数が変わっても 2D と同じ割合で伸び縮みする。
   * 最初に立て看板の準備（形・位置・向きと、描く順の割り当て）をする。Layer3DBillboards.prepare は
   * 「カメラの位置・向きを決め終えた後、描く前に呼ぶ」「カメラは親を持たない」が前提なので、ここで守る：
   * カメラの位置・向きは tick とカメラの操作（更新の側）で決め終えていて、ここでは変えない。カメラはシーンに足さない（親を持たない）。
   * 立て看板の番号は地面の数（_groundCount）からの連番なので、地面の番号の続きになり、地面の後に描かれる。
   * canvas の width・height は読むだけで書かない。
   * @returns {void}
   */
  render() {
    const camera = this._camera.object;
    this._billboards.prepare(camera, this._groundCount);
    this._target.render(this._renderer, this._scene, camera, this._canvas.width, this._canvas.height);
  }
}
