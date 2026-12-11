/**
 * @fileoverview 責務: カメラの状態（寄る先の点・見下ろす角度・倍率）と投影の設定から、カメラの位置・向き・写す範囲（姿勢）を求める計算と、
 * 投影の名前・既定の画角・写す奥行きの限界だけを持つ。Three.js を import しない（Node.js のテストで読み込めるように）。
 */
import { mapToWorld } from './Layer3DCoords.js';

/**
 * 正投影の名前。遠近が付かず、地図の 1 単位が画面の上で一定の大きさに写る。
 * @type {string}
 */
export const ORTHOGRAPHIC = 'orthographic';

/**
 * 透視投影の名前。遠いほど小さく写る。
 * @type {string}
 */
export const PERSPECTIVE = 'perspective';

/**
 * 指定できる投影の名前の一覧（凍結）。
 * @type {ReadonlyArray<string>}
 */
export const PROJECTIONS = Object.freeze([ORTHOGRAPHIC, PERSPECTIVE]);

/**
 * 透視投影の縦の画角の既定（度）。
 * @type {number}
 */
export const DEFAULT_FOV = 45;

/**
 * 真上からの見下ろしの角度（度）。見下ろす角度の上限でもある（地面からの角度。90 が真下、0 が真横）。
 * @type {number}
 */
export const TOP_DOWN_ANGLE = 90;

/**
 * カメラの写す奥行きの限界の基準（地図の単位）。寄る先の点から、カメラの向きに沿って前後（透視投影は奥）この距離まで物が欠けない。
 * 描画先に深さの記録を持たず、深さの比べも使わない（描く順だけで重ねる。09-02）ので、near・far は物が欠けるかどうかだけに効く。
 * 深さの精度の問題は起きないため、広く取ってよい。
 * @type {number}
 */
export const CAMERA_DEPTH_RANGE = 100000;

/**
 * 透視投影で、カメラから寄る先の点までの距離に対する near の割合。これより手前（寄る先の点までの距離の 1/100 より近い物）だけが写らない。
 * @type {number}
 */
export const PERSPECTIVE_NEAR_RATIO = 0.01;

/**
 * カメラの投影の設定。
 * @typedef {object} CameraLens
 * @property {string} projection ORTHOGRAPHIC か PERSPECTIVE
 * @property {number} fov 透視投影の縦の画角（度）。透視投影のときだけ使う
 * @property {number} width 論理解像度の幅
 * @property {number} height 論理解像度の高さ
 */

/**
 * カメラの状態。
 * @typedef {object} CameraState
 * @property {number} x 寄る先の点の地図の x
 * @property {number} y 寄る先の点の地図の y
 * @property {number} angle 見下ろす角度（度、0 以上 90 以下。90 が真下）
 * @property {number} zoom 見下ろしと比べた拡大の倍率（正の数）
 */

/**
 * カメラの姿勢（書き換えない約束）。
 * @typedef {object} CameraPose
 * @property {string} projection ORTHOGRAPHIC か PERSPECTIVE
 * @property {number} width 論理解像度の幅
 * @property {number} height 論理解像度の高さ
 * @property {{x: number, y: number, z: number}} position カメラの位置（3D の座標）
 * @property {number} rotationX X 軸まわりの回転（ラジアン）。値は -angle。向きはこの回転だけで決める（lookAt を使わない）
 * @property {{x: number, y: number, z: number}} forward 見る向き（単位ベクトル）
 * @property {{x: number, y: number, z: number}} up 画面の上の向き（単位ベクトル）
 * @property {{x: number, y: number, z: number}} right 画面の右の向き（単位ベクトル）
 * @property {number} near 写す範囲の手前の限界
 * @property {number} far 写す範囲の奥の限界
 * @property {number|null} halfWidth 正投影の写す範囲の幅の半分（透視投影では null）
 * @property {number|null} halfHeight 正投影の写す範囲の高さの半分（透視投影では null）
 * @property {number|null} fov 透視投影の縦の画角（度）（正投影では null）
 * @property {number|null} aspect 透視投影の縦横比 幅 ÷ 高さ（正投影では null）
 * @property {number} pixelScale 1 論理画素に当たる長さ。正投影ではカメラの面の上で 1 ÷ zoom、
 *   透視投影では深さ 1 のところで 2 × tan(fov ÷ 2) ÷ height
 */

/**
 * 見下ろしの状態（寄る先の点 = 地図の中心、角度 90、倍率 1）を返す。
 * @param {number} width 論理解像度の幅
 * @param {number} height 論理解像度の高さ
 * @returns {CameraState} 新しい状態
 */
export function homeState(width, height) {
  return { x: width / 2, y: height / 2, angle: TOP_DOWN_ANGLE, zoom: 1 };
}

/**
 * 度をラジアンへ変える。
 * @param {number} deg 度
 * @returns {number} ラジアン
 */
function toRadians(deg) {
  return (deg * Math.PI) / 180;
}

/**
 * 状態と投影の設定からカメラの姿勢を求める。
 *
 * 向き：カメラは常に地図の北（y の小さい向き、3D の −Z）を向いたまま、南側（y の大きい側）へ倒れる。
 * X 軸まわりの回転だけで決め、rotationX = −angle（ラジアン）。s = sin(angle)、c = cos(angle) のとき
 * forward = (0, −s, −c)、up = (0, c, −s)、right = (1, 0, 0)。lookAt は見る向きと up が平行になる真横で向きが定まらないので使わない。
 * 角度 90・0 では s・c に 1・0（0・1）をそのまま使う（Math.cos(π/2) の誤差で、見下ろしの位置・地面の座標がずれないように）。
 *
 * 位置 = 寄る先の点から −forward の向きに距離 D 離れた点 = (fx, s × D, fy + c × D)。
 * 正投影は D = CAMERA_DEPTH_RANGE、near = 0、far = 2 × CAMERA_DEPTH_RANGE、写す範囲は幅・高さを zoom で割った半分。
 * 透視投影は D = L = 高さ ÷ (2 × zoom × tan(fov ÷ 2))（カメラの面に平行な面の 1 単位が zoom 画素になる距離）、
 * near = L × PERSPECTIVE_NEAR_RATIO、far = L + CAMERA_DEPTH_RANGE。
 * 深さの比べ・記録を使わないので、near・far に精度の問題は無い。
 *
 * 地図の x = +X、地図の y = +Z、上 = +Y という Layer3DCoords.js の対応を前提にしている（対応を変えるときはここも直す）。
 * @param {CameraLens} lens 投影の設定
 * @param {CameraState} state カメラの状態
 * @returns {CameraPose} 新しい姿勢
 */
export function cameraPose(lens, state) {
  const { projection, fov, width, height } = lens;
  const { x, y, angle, zoom } = state;
  let s;
  let c;
  if (angle === TOP_DOWN_ANGLE) {
    s = 1;
    c = 0;
  } else if (angle === 0) {
    s = 0;
    c = 1;
  } else {
    s = Math.sin(toRadians(angle));
    c = Math.cos(toRadians(angle));
  }
  // 0 - s のように書くのは、s が 0 のとき -0 を作らないため。
  const forward = { x: 0, y: 0 - s, z: 0 - c };
  const up = { x: 0, y: c, z: 0 - s };
  const right = { x: 1, y: 0, z: 0 };
  const rotationX = angle === TOP_DOWN_ANGLE ? -Math.PI / 2 : 0 - toRadians(angle);
  const target = mapToWorld(x, y);

  const perspective = projection === PERSPECTIVE;
  const tanHalf = perspective ? Math.tan(toRadians(fov) / 2) : 0;
  const distance = perspective ? height / (2 * zoom * tanHalf) : CAMERA_DEPTH_RANGE;
  const position = {
    x: target.x - forward.x * distance,
    y: target.y - forward.y * distance,
    z: target.z - forward.z * distance,
  };
  return {
    projection,
    width,
    height,
    position,
    rotationX,
    forward,
    up,
    right,
    near: perspective ? distance * PERSPECTIVE_NEAR_RATIO : 0,
    far: perspective ? distance + CAMERA_DEPTH_RANGE : 2 * CAMERA_DEPTH_RANGE,
    halfWidth: perspective ? null : width / 2 / zoom,
    halfHeight: perspective ? null : height / 2 / zoom,
    fov: perspective ? fov : null,
    aspect: perspective ? width / height : null,
    pixelScale: perspective ? (2 * tanHalf) / height : 1 / zoom,
  };
}
