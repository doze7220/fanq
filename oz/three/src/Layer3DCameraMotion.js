/**
 * @fileoverview 責務: 3D の層のカメラの投影の設定と状態（寄る先の点・見下ろす角度・倍率）を持ち、渡された経過時間で目標の状態へ動かし、今の姿勢（Layer3DCameraPose）を求めて持つ。
 * Three.js を import しない（Node.js のテストで読み込めるように）。時間は自分で取得せず、advance(dt) で渡された分だけ進む。
 */
import { Layer3DTween } from './Layer3DTween.js';
import { ORTHOGRAPHIC, DEFAULT_FOV, homeState, cameraPose } from './Layer3DCameraPose.js';

/**
 * 状態（x, y, angle, zoom）を Layer3DTween の値の組（この順）にする。
 * @param {{x: number, y: number, angle: number, zoom: number}} state 状態
 * @returns {number[]} 値の組
 */
function toValues(state) {
  return [state.x, state.y, state.angle, state.zoom];
}

/**
 * カメラの投影の設定と状態、その動き、今の姿勢を持つ。
 * 4つの値（x・y・angle・zoom）は、それぞれ同じ割合（Layer3DTween の easeOut）で今の値から目標へ補う。
 * 角度は 0〜90 の数値のまま補い、向きの回転は補わない（途中で跳ねたり裏返ったりしない）。
 * 姿勢（pose）は、動きが変わったとき・動きが進んだときにだけ求め直して持つ（書き換えない約束）。
 */
export class Layer3DCameraMotion {
  /**
   * 正投影・既定の画角、見下ろしの状態で止まっている。姿勢を求めて持つ。
   * @param {number} width 論理解像度の幅
   * @param {number} height 論理解像度の高さ
   */
  constructor(width, height) {
    /** @type {number} 論理解像度の幅 */
    this._width = width;
    /** @type {number} 論理解像度の高さ */
    this._height = height;
    /** @type {string} 投影の名前 */
    this._projection = ORTHOGRAPHIC;
    /** @type {number} 透視投影の縦の画角（度） */
    this._fov = DEFAULT_FOV;
    /** @type {Layer3DTween} 状態 [x, y, angle, zoom] の動き */
    this._tween = new Layer3DTween(toValues(homeState(width, height)));
    /** @type {import('./Layer3DCameraPose.js').CameraPose} 今の姿勢 */
    this._pose = this._computePose();
  }

  /**
   * 今の状態と投影の設定から姿勢を求める。
   * @returns {import('./Layer3DCameraPose.js').CameraPose} 新しい姿勢
   */
  _computePose() {
    return cameraPose(
      { projection: this._projection, fov: this._fov, width: this._width, height: this._height },
      this.state,
    );
  }

  /**
   * 動きを取りやめて、投影の設定を替え、見下ろしの状態にして、姿勢を求め直す。
   * @param {string} [projection] 投影の名前。undefined なら正投影
   * @param {number} [fov] 透視投影の縦の画角（度）。undefined なら DEFAULT_FOV
   * @returns {void}
   */
  reset(projection, fov) {
    this._projection = projection === undefined ? ORTHOGRAPHIC : projection;
    this._fov = fov === undefined ? DEFAULT_FOV : fov;
    this._tween.set(toValues(homeState(this._width, this._height)));
    this._pose = this._computePose();
  }

  /**
   * 目標の状態へ動かし始める。今の値が始まりになる（途中で呼んでも跳ばない）。
   * duration が 0 ならこの場で目標の状態・姿勢になる。
   * @param {{x: number, y: number, angle: number, zoom: number}} target 目標の状態（検証済み）
   * @param {number} duration かかる時間（ミリ秒。0 以上）
   * @returns {void}
   */
  moveTo(target, duration) {
    this._tween.start(toValues(target), duration);
    this._pose = this._computePose();
  }

  /**
   * 渡された時間だけ動きを進め、状態が変わり得たときは姿勢を求め直す。
   * @param {number} dt 進める時間（ミリ秒）
   * @returns {boolean} 動いていて姿勢を求め直したなら true。止まっていて何もしなかったなら false
   */
  advance(dt) {
    if (!this._tween.advance(dt)) return false;
    this._pose = this._computePose();
    return true;
  }

  /**
   * 動いている途中か。
   * @returns {boolean}
   */
  get moving() {
    return this._tween.moving;
  }

  /**
   * 今の姿勢（書き換えない約束）。
   * @returns {import('./Layer3DCameraPose.js').CameraPose}
   */
  get pose() {
    return this._pose;
  }

  /**
   * 今の状態を、新しいオブジェクトで返す。
   * @returns {{x: number, y: number, angle: number, zoom: number}} 今の状態
   */
  get state() {
    const t = this._tween;
    return { x: t.valueAt(0), y: t.valueAt(1), angle: t.valueAt(2), zoom: t.valueAt(3) };
  }
}
