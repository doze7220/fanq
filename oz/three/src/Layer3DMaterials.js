/**
 * @fileoverview 責務: 地面と立て看板の材質の作成（物ごとに1つ）と、画像ごとのテクスチャの共有（同じ画像を GPU に1回だけ送る）。
 * 描く順だけで重ねるための材質の設定を持つ。
 */
import { MeshBasicMaterial, NearestFilter, Texture } from 'three';
import { PREMULTIPLIED_BLENDING, applyTextureColorSettings, toColor } from './Layer3DColor.js';

/**
 * すべての材質に当てる共通の設定。
 * transparent: true はすべてを同じ半透明の一覧に入れ、renderOrder だけで描く順を決めるため。
 * depthTest・depthWrite を false にするのは、深さで重ねず（地面どうし・立て看板が同じ高さでもちらつかない）、描く順だけで決めるため。
 * 混ぜ方は Canvas 2D と同じ premultiplied の source-over（Layer3DColor.js の PREMULTIPLIED_BLENDING）。
 * @type {object}
 */
const PAINTER_SETTINGS = Object.freeze({
  transparent: true,
  depthTest: false,
  depthWrite: false,
  ...PREMULTIPLIED_BLENDING,
});

/**
 * 材質を作る。呼び出し側（Layer3DView）が1つ持つ。
 * 材質は物（地面・立て看板）ごとに1つ作り、共有しない。物ごとに材質を分けるのは、不透明度を物ごとに変えるため
 * （Layer3DLook が材質の不透明度と色を書き換えるので、同じ材質を使う他の物まで変わってしまわないように）。
 * 共有するのは画像のテクスチャだけで、同じ画像を使う物の材質は同じ Texture を指す。
 */
export class Layer3DMaterials {
  /**
   * 画像ごとのテクスチャの入れ物を空で作る。
   */
  constructor() {
    /**
     * 画像ごとのテクスチャ（同じ画像のオブジェクトには同じ Texture を返す）。
     * @type {Map<object, Texture>}
     */
    this._imageTextures = new Map();
  }

  /**
   * 単色の材質を作る（物ごとに新しく作る）。光の当たらない単色（MeshBasicMaterial）。
   * @param {string} color '#rgb' か '#rrggbb' の色（検証は呼び出し側が済ませている前提）
   * @returns {MeshBasicMaterial} 描く順だけで重ねる単色の材質
   */
  colorMaterial(color) {
    return new MeshBasicMaterial({ color: toColor(color), ...PAINTER_SETTINGS });
  }

  /**
   * 画像の材質を、呼ぶたびに新しく作って返す（物ごとに1つ。不透明度を物ごとに変えるため）。
   * 同じ画像（同じオブジェクト）の材質は同じ Texture を使い、画像の写しを作らない
   * （同じ Texture を使う材質どうしは GPU のテクスチャを共有し、同じ設定の材質はシェーダのプログラムも共有する）。
   * テクスチャの設定：minFilter・magFilter は NearestFilter（最も近い画素。補間しない）、generateMipmaps は false（縮小で混ざらない）、
   * 色の設定は applyTextureColorSettings（値を変換しない・premultiplied で送る）、flipY は既定の true（PlaneGeometry の UV の向きと合う）。
   * 画像の 1 画素 = 地図の 1 単位。読み込みに失敗した画像（透明な 1 × 1）もそのまま渡せる。
   * 画像の大きさがテクスチャの上限を超えないことは呼び出し側が確かめている前提（超えると Three.js は黙って縮める）。
   * @param {HTMLImageElement|HTMLCanvasElement} image Assets.image(名前) が返す画像
   * @returns {MeshBasicMaterial} 描く順だけで重ねる画像の材質（物ごとの新しい材質。テクスチャだけが同じ画像の物と共有される。テクスチャは dispose しない）
   */
  imageMaterial(image) {
    let texture = this._imageTextures.get(image);
    if (texture === undefined) {
      texture = new Texture(image);
      texture.magFilter = NearestFilter;
      texture.minFilter = NearestFilter;
      texture.generateMipmaps = false;
      applyTextureColorSettings(texture);
      texture.needsUpdate = true;
      this._imageTextures.set(image, texture);
    }
    return new MeshBasicMaterial({ map: texture, ...PAINTER_SETTINGS });
  }
}
