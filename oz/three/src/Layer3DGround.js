/**
 * @fileoverview 責務: 地面（単色の矩形・画像）の Three.js の平らな面の物体を、地図の座標の左上と大きさから作る。
 * 材質は呼び出し側から受け取り、動かす・取り除く操作は持たない。
 */
import { Mesh, PlaneGeometry } from 'three';
import { mapToWorld } from './Layer3DCoords.js';

/**
 * 単色の地面の設定。
 * @typedef {object} GroundSpec
 * @property {number} x 左上の地図の x
 * @property {number} y 左上の地図の y
 * @property {number} width 幅（正の有限数）
 * @property {number} height 高さ（正の有限数）
 * @property {string} color '#rgb' か '#rrggbb' の色
 */

/**
 * 単色の地面を作る。X 軸まわりに -π/2 回して上（+Y）へ向け、中心を mapToWorld で求めた位置に置く。
 * 回転は Layer3DCoords.js の対応（地面は XZ 平面、上 = +Y）を前提にしている。
 * 材質（色を含む）は引数で受け取る（Layer3DMaterials.colorMaterial が作る）。引数の検証は呼び出し側（Layer3D）が済ませている前提。
 * @param {GroundSpec} ground 地面の設定（color は使わない。色は material が持つ）
 * @param {import('three').Material} material 地面の材質
 * @returns {Mesh} 地面の物体
 */
export function createGround({ x, y, width, height }, material) {
  const mesh = new Mesh(new PlaneGeometry(width, height), material);
  mesh.rotation.x = -Math.PI / 2;
  const center = mapToWorld(x + width / 2, y + height / 2);
  mesh.position.set(center.x, center.y, center.z);
  return mesh;
}

/**
 * 画像の地面の設定。
 * @typedef {object} ImageGroundSpec
 * @property {number} x 左上の地図の x
 * @property {number} y 左上の地図の y
 * @property {{width: number, height: number}} image Assets.image(名前) が返す画像（width・height は 1 以上の整数）
 */

/**
 * 画像の地面を作る。画像の 1 画素 = 地図の 1 単位で、(x, y) から幅 image.width・高さ image.height の範囲を覆う。
 * X 軸まわりに -π/2 回すと、面の上 (+Y) は地図の上（-Z）になり、UV の v = 1（テクスチャの flipY: true で画像の上の行）が上に来るので、
 * 画像の左上が地図の (x, y) に来る。引数の検証は呼び出し側（Layer3D）が済ませている前提。
 * @param {ImageGroundSpec} ground 画像の地面の設定
 * @param {import('three').Material} material 地面の材質（Layer3DMaterials.imageMaterial が呼ぶたびに新しく返す、この地面だけの材質。テクスチャは画像ごとに共有される）
 * @returns {Mesh} 地面の物体
 */
export function createImageGround({ x, y, image }, material) {
  const { width, height } = image;
  const mesh = new Mesh(new PlaneGeometry(width, height), material);
  mesh.rotation.x = -Math.PI / 2;
  const center = mapToWorld(x + width / 2, y + height / 2);
  mesh.position.set(center.x, center.y, center.z);
  return mesh;
}
