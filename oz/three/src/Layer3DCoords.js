/**
 * @fileoverview 責務: 地図の座標（2D の論理座標）と 3D の座標の対応だけを持つ。
 * Three.js を import しない（Node.js のテストで読み込めるように）。
 */

/**
 * 地面の高さ（3D の Y 座標）。地面は高さ Y = 0 の XZ 平面にあり、3D の上向きは +Y（Three.js の既定）。
 * @type {number}
 */
export const GROUND_Y = 0;

/**
 * 地図の座標 (x, y) を 3D の座標へ変える。x は右、y は下（2D の論理座標と同じ）。
 * 対応は (x, y) → (X, Y, Z) = (x, GROUND_Y, y)。
 * 地図の座標から 3D の位置への対応は、ここだけで書く。カメラ・地面・立て看板の足元は、位置をこの関数だけを通して求める。
 * 3D の座標から地図の座標への逆向きの対応も、ここ（worldToMap）だけで書く。
 * ただしカメラの向きと高さ（Layer3DCameraPose.js）と地面の回転（Layer3DGround.js）は、この対応
 * （地図の x = +X、地図の y = +Z、上 = +Y）を前提にしているので、対応を変えるときは両方も直す。
 * 立て看板の向きはカメラの向きから決める（Layer3DBillboard.js）ので、軸の対応を前提にしない。
 * @param {number} x 地図の x
 * @param {number} y 地図の y
 * @returns {{x: number, y: number, z: number}} 3D の座標（x = 地図の x、y = GROUND_Y、z = 地図の y）
 */
export function mapToWorld(x, y) {
  return { x, y: GROUND_Y, z: y };
}

/**
 * 3D の座標を地図の座標へ変える（mapToWorld の逆向き）。高さ Y は使わない（地面の上の点を地図へ落とす）。
 * 対応は (X, Y, Z) → (x, y) = (X, Z)。3D の座標から地図の座標への対応は、ここだけで書く。
 * @param {number} x 3D の X
 * @param {number} y 3D の Y（使わない）
 * @param {number} z 3D の Z
 * @returns {{x: number, y: number}} 地図の座標（x = 3D の X、y = 3D の Z）
 */
export function worldToMap(x, y, z) {
  return { x, y: z };
}
