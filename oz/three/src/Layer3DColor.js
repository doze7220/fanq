/**
 * @fileoverview 責務: 3D の層の色を Canvas 2D と同じ値で描くための設定（色の値を線形に直さない、premultiplied の値で混ぜる）だけを持つ。
 * 理由は各設定のドキュメントコメントに書く。
 */
import {
  AddEquation,
  Color,
  CustomBlending,
  LinearSRGBColorSpace,
  NoColorSpace,
  NoToneMapping,
  OneFactor,
  OneMinusSrcAlphaFactor,
} from 'three';

/*
 * 色の考え方（全体）:
 * Canvas 2D は、色の値（sRGB の 0〜255 の値）を線形に直さずにそのまま混ぜる。
 * Three.js の既定は、色を線形の値に直して混ぜ、出力で sRGB に戻すので、半透明の重なりの結果が 2D とずれる。
 * そこで、どこでも値を変換しない（色・テクスチャ・出力のすべてで「値のまま」にする）。
 * Three.js の全体の設定（ColorManagement.enabled など）は変えない（読み込み時の副作用を作らない）。
 */

/**
 * 色の文字列を、値を変えずに持つ Three.js の Color にする。
 * '#rgb' は各桁 ÷ 15、'#rrggbb' は各2桁 ÷ 255 の値をそのまま持つ（LinearSRGBColorSpace を指定すると
 * 作業の色空間への変換が起きない）。背景色と単色の材質に使う。
 * 2D で同じ色を塗ったときと同じ値になる（値 k ÷ 255 を 8 ビットに書くと k に戻る）。
 * @param {string} color '#rgb' か '#rrggbb' の色（形の検証は呼び出し側が済ませている前提）
 * @returns {Color} 値を変換しない色
 */
export function toColor(color) {
  return new Color().setStyle(color, LinearSRGBColorSpace);
}

/**
 * 描画器の色の設定を、値を変換しない形にする。
 * outputColorSpace を LinearSRGBColorSpace にすると、canvas へ描くときに sRGB に直さない
 * （描画先に描くときは Three.js が作業の色空間＝線形として扱い、もともと変換しない）。
 * gl.drawingBufferColorSpace は 'srgb' のままなので、ブラウザは 2D の canvas と同じく sRGB として表示する。
 * toneMapping は既定と同じ NoToneMapping を明示する（色が変わらないことをここで保証する）。
 * @param {import('three').WebGLRenderer} renderer 描画器
 * @returns {void}
 */
export function applyRendererColorSettings(renderer) {
  renderer.outputColorSpace = LinearSRGBColorSpace;
  renderer.toneMapping = NoToneMapping;
}

/**
 * 画像のテクスチャの色の設定を、値を変換しない形にする。
 * colorSpace を NoColorSpace にすると、GPU には RGBA8 で値のまま読まれ、画像に埋め込まれた色の情報でも変換されない。
 * premultiplyAlpha を true にすると、送るときにブラウザが色に不透明度を掛けた値にする
 * （Canvas 2D も画像を premultiplied の値で持って混ぜるので、半透明の画素の丸めを 2D に近づける）。
 * @param {import('three').Texture} texture テクスチャ
 * @returns {void}
 */
export function applyTextureColorSettings(texture) {
  texture.colorSpace = NoColorSpace;
  texture.premultiplyAlpha = true;
}

/**
 * premultiplied の値の source-over の混ぜ方（Canvas 2D の重ね方と同じ式: 結果 = src + dst × (1 − src.a)）。
 * 材質の設定に展開して使う。単色の材質（不透明度 1）に当てても、結果は通常の混ぜ方と同じになる。
 * 材質の premultipliedAlpha は false のままにする（true にするとシェーダが色に不透明度をもう一度掛ける）。
 * 不透明度を変えるときは、色にも同じ値を掛ける（Layer3DLook.js）。
 * @type {{blending: number, blendEquation: number, blendSrc: number, blendDst: number}}
 */
export const PREMULTIPLIED_BLENDING = Object.freeze({
  blending: CustomBlending,
  blendEquation: AddEquation,
  blendSrc: OneFactor,
  blendDst: OneMinusSrcAlphaFactor,
});
