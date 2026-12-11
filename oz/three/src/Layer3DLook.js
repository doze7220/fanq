/**
 * @fileoverview 責務: 地面・立て看板1つの見え方（不透明度とそのだんだんの変化、隠す・見せる、描く部分の有無）を持ち、
 * 材質の色・不透明度と物体の表示（visible）に書き込む。Three.js を import しない（材質・物体はダックタイピングで扱う）。
 */
import { Layer3DTween } from './Layer3DTween.js';

/**
 * 物1つの見え方。
 *
 * 色の重ね方（premultiplied を崩さない）：
 * 材質の混ぜ方は premultiplied の source-over（結果 = src + dst × (1 − src.a)）で、premultipliedAlpha は false のまま。
 * このときシェーダの出力は「色 = material.color × テクスチャの色、不透明度 = material.opacity × テクスチャの不透明度」になる
 * （色に不透明度をもう一度掛けない）。そこで不透明度 o のとき、material.opacity = o に加えて material.color も「元の色 × o」にする。
 * すると出力は (o × テクスチャの色（premultiplied）, o × テクスチャの不透明度) になり、
 * Canvas 2D で globalAlpha = o にして描いたとき（src × o を source-over で重ねる）と同じ式になる。
 * 元の色は、作ったときの material.color の r・g・b を写して持つ（画像の材質では白、単色の材質では指定した色）。
 * material.color.setRGB(r × o, g × o, b × o) は、第4引数を省くと色空間の変換が起きず、渡した値がそのまま入る
 * （Layer3DColor.js の toColor が持たせた値と同じ線形の空間）ので、色の値の考え方は変わらない。
 *
 * 隠す：mesh.visible に「見せている && 描く部分がある」を書く。mesh.visible を書くのはこのクラスだけ。
 * 隠しても不透明度の値とその動きは変わらない（見せると、その時点の不透明度で見える）。
 *
 * 時間は自分で取得せず、advance(dt) で渡された分だけ不透明度の動きが進む（呼ぶのは Layer3DView.tick）。
 */
export class Layer3DLook {
  /**
   * 物体の材質の色を元の色として写し、不透明度 1・見せている・描く部分がある、で書き込む。
   * @param {{ visible: boolean, material: { opacity: number, color: { r: number, g: number, b: number, setRGB: (r: number, g: number, b: number) => unknown } } }} mesh 見え方を書き込む物体
   */
  constructor(mesh) {
    /** @type {typeof mesh} 書き込み先の物体 */
    this._mesh = mesh;
    const color = mesh.material.color;
    /** @type {number} 元の色の赤（0〜1） */
    this._r = color.r;
    /** @type {number} 元の色の緑（0〜1） */
    this._g = color.g;
    /** @type {number} 元の色の青（0〜1） */
    this._b = color.b;
    /** @type {Layer3DTween} 不透明度の動き（値は1つ） */
    this._tween = new Layer3DTween([1]);
    /** @type {boolean} 見せているか（setVisible で決めた値） */
    this._visible = true;
    /** @type {boolean} 描く部分があるか（setDrawable で決めた値） */
    this._drawable = true;
    this._writeMaterial();
    this._writeVisible();
  }

  /**
   * 今の不透明度（だんだん変えている途中なら、その時点の値）。
   * @returns {number} 0 以上 1 以下
   */
  get opacity() {
    return this._tween.valueAt(0);
  }

  /**
   * 見せているか（setVisible で決めた値。描く部分の有無は含まない）。
   * @returns {boolean}
   */
  get visible() {
    return this._visible;
  }

  /**
   * 不透明度をすぐ変える。だんだん変えている途中なら、その動きを取りやめる。検証は呼び出し側が済ませている。
   * @param {number} opacity 0 以上 1 以下
   * @returns {void}
   */
  setOpacity(opacity) {
    this._tween.set([opacity]);
    this._writeMaterial();
  }

  /**
   * 不透明度を、今の値から opacity へ、duration ミリ秒かけて変える（速さの変化は easeOut）。
   * 動いている途中で呼んだら、その時点の不透明度から動き始める。duration が 0 ならすぐ変える。検証は呼び出し側が済ませている。
   * @param {number} opacity 目標の不透明度（0 以上 1 以下）
   * @param {number} duration かかる時間（ミリ秒。0 以上）
   * @returns {void}
   */
  fadeTo(opacity, duration) {
    this._tween.start([opacity], duration);
    this._writeMaterial();
  }

  /**
   * 隠す（false）・見せる（true）。一瞬で切り替える。
   * 不透明度の値も、だんだん変える動きも変えない（見せると、その時点の不透明度で見える）。検証は呼び出し側が済ませている。
   * @param {boolean} visible 見せるか
   * @returns {void}
   */
  setVisible(visible) {
    this._visible = visible;
    this._writeVisible();
  }

  /**
   * 描く部分の有無を物体の表示に合わせる（mesh.visible = 見せている && 描く部分がある）。
   * 描画の中（Layer3DView.render の最初の Layer3DBillboards.prepare → Layer3DBillboard.sync）から呼ばれる例外。
   * 描く部分の有無はコマの形を書き直すときに決まり、形の書き直しと同じく prepare の「描く前の準備」として、描画先に描く前に行う
   * （prepare が描画の中で状態を変えるのと同じ理由）。ゲームが決める不透明度・隠すの値は変えず、
   * mesh.visible に描く部分の有無を合わせて書くだけ。
   * @param {boolean} drawable 描く部分があるか
   * @returns {void}
   */
  setDrawable(drawable) {
    this._drawable = drawable;
    this._writeVisible();
  }

  /**
   * 不透明度の動きを、渡された時間だけ進める。動いているときだけ材質に書き込む。
   * 呼ぶのは Layer3DView.tick（固定ティックごと。render の中では呼ばない）。
   * @param {number} dt 進める時間（ミリ秒）
   * @returns {void}
   */
  advance(dt) {
    if (this._tween.advance(dt)) this._writeMaterial();
  }

  /**
   * 材質の不透明度と色（元の色 × 不透明度）を書き込む。
   * @returns {void}
   */
  _writeMaterial() {
    const o = this._tween.valueAt(0);
    const material = this._mesh.material;
    material.opacity = o;
    material.color.setRGB(this._r * o, this._g * o, this._b * o);
  }

  /**
   * 物体の表示（見せている && 描く部分がある）を書き込む。
   * @returns {void}
   */
  _writeVisible() {
    this._mesh.visible = this._visible && this._drawable;
  }
}
