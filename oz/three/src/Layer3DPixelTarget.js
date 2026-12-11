/**
 * @fileoverview 責務: 3D の層を論理解像度ちょうどの描画先に描き、canvas の画素数いっぱいに最も近い画素で拡大して写す。
 * canvas の大きさ・style は書かない。
 */
import {
  Mesh,
  MeshBasicMaterial,
  NearestFilter,
  NoBlending,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  WebGLRenderTarget,
} from 'three';

/**
 * 論理解像度の描画先と、それを canvas へ最も近い画素で写すための物を持つ。
 * 描画先の大きさは論理解像度だけで決まり、ウィンドウの大きさに左右されない（論理解像度の 1 単位 = 描画先の 1 画素になるのは論理解像度が整数のとき）。
 * 描画先のテクスチャは色空間の変換をしない（NoColorSpace）ので、描画先に入った値がそのまま canvas に写る。
 */
export class Layer3DPixelTarget {
  /**
   * 描画先と、写すためのシーン・カメラを作る。
   * 描画先の大きさは Math.max(1, Math.round(width)) × Math.max(1, Math.round(height))。論理解像度が整数でないときは四捨五入する。
   * 描画先は最も近い画素の拡大・縮小（NearestFilter）、ミップマップなし。
   * depthBuffer を false にするのは、すべての材質が深さを使わず（描く順だけで重ねる）、深さの記録が要らないため。
   * 写すカメラは (-1, 1, 1, -1) の範囲の正投影で z = 1 に置き、面（2 × 2、z = 0）をカメラからの距離 1（写す範囲 0〜2 の中）で
   * 画面いっぱいに写す。描画先のテクスチャは flipY: false なので、UV (0, 0) が描画先の下の行に当たり、上下は反転しない。
   * @param {number} width 論理解像度の幅
   * @param {number} height 論理解像度の高さ
   */
  constructor(width, height) {
    this._target = new WebGLRenderTarget(Math.max(1, Math.round(width)), Math.max(1, Math.round(height)), {
      minFilter: NearestFilter,
      magFilter: NearestFilter,
      generateMipmaps: false,
      depthBuffer: false,
    });
    const quad = new Mesh(
      new PlaneGeometry(2, 2),
      new MeshBasicMaterial({
        map: this._target.texture,
        depthTest: false,
        depthWrite: false,
        blending: NoBlending,
        toneMapped: false,
      }),
    );
    quad.frustumCulled = false;
    this._quadScene = new Scene();
    this._quadScene.add(quad);
    this._quadCamera = new OrthographicCamera(-1, 1, 1, -1, 0, 2);
    this._quadCamera.position.z = 1;
  }

  /**
   * シーンを描画先に描き、描画先を canvas の今の画素数いっぱいに最も近い画素で写す。
   * 背景色の消去も描画先に対して行われる。写すときの描画の範囲（viewport）は (0, 0, outputWidth, outputHeight)。
   * canvas の大きさ・style は書かない（画素数は読むだけ）。
   * @param {import('three').WebGLRenderer} renderer 描画器
   * @param {import('three').Scene} scene 描くシーン
   * @param {import('three').Camera} camera 描くカメラ
   * @param {number} outputWidth canvas の今の画素数の幅
   * @param {number} outputHeight canvas の今の画素数の高さ
   * @returns {void}
   */
  render(renderer, scene, camera, outputWidth, outputHeight) {
    renderer.setRenderTarget(this._target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.setViewport(0, 0, outputWidth, outputHeight);
    renderer.render(this._quadScene, this._quadCamera);
  }
}
