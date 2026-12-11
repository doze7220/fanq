/**
 * @fileoverview 責務: 3D の層のカメラ。Three.js のカメラの物の作成・作り直しと、カメラの動き（Layer3DCameraMotion）の姿勢の書き込み、
 * その姿勢での地面の座標の求め（Layer3DGroundPick）への委譲。姿勢・動き・地面の座標の計算は持たない（Layer3DCameraPose・Layer3DCameraMotion・Layer3DGroundPick）。
 */
import { OrthographicCamera, PerspectiveCamera, Vector3 } from 'three';
import { Layer3DCameraMotion } from './Layer3DCameraMotion.js';
import { PERSPECTIVE } from './Layer3DCameraPose.js';
import { groundAt } from './Layer3DGroundPick.js';

/**
 * カメラを倒す回転の軸（X 軸）。向きは lookAt を使わず、この軸まわりの回転だけで決める。
 * @type {Vector3}
 */
const X_AXIS = new Vector3(1, 0, 0);

/**
 * 3D の層のカメラ。Layer3DCameraMotion が持つ姿勢を、Three.js のカメラの物へ書き込む。
 *
 * 書き込みの手順：position.set、quaternion.setFromAxisAngle(X 軸, rotationX)、near・far、
 * 正投影なら left・right・top・bottom、透視投影なら fov・aspect（zoom はどちらも 1 のまま。範囲は left などで決める）、
 * updateProjectionMatrix()、updateMatrixWorld()。updateProjectionMatrix は、描画器が通常の描画では呼ばないので自分で呼ぶ。
 * 書き込む時期は、作り直したとき（constructor・reset）・moveTo のとき・advance で状態が変わったときだけ。
 * render の中では書かない（描画の中で状態を変えない）。
 *
 * lookAt と up を使わない理由：見る向きと up が平行になる真横（角度 0）で向きが定まらず、補い方によっては裏返るため。
 * カメラはシーンに足さない（親を持たない）。Layer3DBillboards.prepare の前提（位置と向きを決め終えた後に呼ぶ・親を持たない）を守るため。
 */
export class Layer3DCamera {
  /**
   * 正投影の見下ろしのカメラを作る（論理解像度の全体を写す）。
   * @param {number} width 論理解像度の幅
   * @param {number} height 論理解像度の高さ
   */
  constructor(width, height) {
    /** @type {Layer3DCameraMotion} 状態・動き・姿勢（Three.js なし） */
    this._motion = new Layer3DCameraMotion(width, height);
    /** @type {OrthographicCamera|PerspectiveCamera} 今の Three.js のカメラの物 */
    this._object = this._create();
    this._write();
  }

  /**
   * 今の姿勢の投影に合わせて、Three.js のカメラの物を新しく作る。
   * @returns {OrthographicCamera|PerspectiveCamera} 新しいカメラの物
   */
  _create() {
    return this._motion.pose.projection === PERSPECTIVE ? new PerspectiveCamera() : new OrthographicCamera();
  }

  /**
   * 今の姿勢を Three.js のカメラの物へ書き込む（書き込みの手順はクラスのコメント）。
   * @returns {void}
   */
  _write() {
    const pose = this._motion.pose;
    const camera = this._object;
    camera.position.set(pose.position.x, pose.position.y, pose.position.z);
    camera.quaternion.setFromAxisAngle(X_AXIS, pose.rotationX);
    camera.near = pose.near;
    camera.far = pose.far;
    if (pose.projection === PERSPECTIVE) {
      camera.fov = pose.fov;
      camera.aspect = pose.aspect;
    } else {
      camera.left = -pose.halfWidth;
      camera.right = pose.halfWidth;
      camera.top = pose.halfHeight;
      camera.bottom = -pose.halfHeight;
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }

  /**
   * カメラを作り直し（Three.js のカメラの物も新しくなる）、見下ろしの状態から始める。動いている途中なら動きを取りやめる。
   * @param {string} [projection] 投影の名前。undefined なら正投影
   * @param {number} [fov] 透視投影の縦の画角（度）。undefined なら既定
   * @returns {void}
   */
  reset(projection, fov) {
    this._motion.reset(projection, fov);
    this._object = this._create();
    this._write();
  }

  /**
   * 目標の状態へ動かし始める（duration が 0 ならこの場でその状態になる）。引数の検証は呼び出し側が済ませている前提。
   * @param {{x: number, y: number, angle: number, zoom: number}} target 目標の状態
   * @param {number} duration かかる時間（ミリ秒。0 以上）
   * @returns {void}
   */
  moveTo(target, duration) {
    this._motion.moveTo(target, duration);
    this._write();
  }

  /**
   * 渡された時間だけ動きを進める。状態が変わったときだけ書き込む。
   * @param {number} dt 進める時間（ミリ秒）
   * @returns {void}
   */
  advance(dt) {
    if (this._motion.advance(dt)) this._write();
  }

  /**
   * 動いている途中か。
   * @returns {boolean}
   */
  get moving() {
    return this._motion.moving;
  }

  /**
   * 今の Three.js のカメラの物。reset のたびに別の物になるので、描くたびにここから取る。
   * @returns {OrthographicCamera|PerspectiveCamera}
   */
  get object() {
    return this._object;
  }

  /**
   * 論理座標の位置に映っている地面の地図の座標を求める（今の姿勢で。計算は Layer3DGroundPick）。
   * @param {number} x 論理座標の x（有限の数値。検証は呼び出し側）
   * @param {number} y 論理座標の y（有限の数値。検証は呼び出し側）
   * @returns {{x: number, y: number}|null} 地面の地図の座標。映っていなければ null
   */
  groundAt(x, y) {
    return groundAt(this._motion.pose, x, y);
  }
}
