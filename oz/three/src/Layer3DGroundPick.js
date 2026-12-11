/**
 * @fileoverview 責務: 論理座標（ポインタの x, y）から、カメラの姿勢（Layer3DCameraPose）で映っている地面（高さ 0 の平面）の地図の座標を求める計算だけを持つ。
 * Three.js を import しない（Node.js のテストで読み込めるように）。
 */
import { GROUND_Y, worldToMap } from './Layer3DCoords.js';
import { PERSPECTIVE } from './Layer3DCameraPose.js';

/**
 * 論理座標に映っている地面の地図の座標を求める。
 *
 * 画面の中心からのずれ（論理画素、上が正）：sx = x − 幅/2、sy = 高さ/2 − y。k = pose.pixelScale。
 * - 正投影：光線の始まり O = 位置 + right × sx × k + up × sy × k、向き d = forward。
 * - 透視投影：O = 位置、d = forward + (right × sx + up × sy) × k。d · forward = 1 なので、下の t がそのままカメラの向きに沿った深さになる。
 *
 * d.y が負でなければ（下を向いていない＝地平線より上か水平）null。t = (GROUND_Y − O.y) ÷ d.y が near より小さいか
 * far より大きければ、写す範囲の外なので映っていないとして null。それ以外は交わる点 O + d × t を worldToMap で地図の座標にして返す。
 * 画面の外の論理座標（押したまま canvas の外へ出たときなど）も、同じ式で延ばして求める。
 *
 * 描くカメラ（Layer3DCamera が Three.js のカメラへ書き込む値）と同じ姿勢（Layer3DCameraPose.cameraPose の結果）から求めるので、描かれた絵と食い違わない。
 * @param {import('./Layer3DCameraPose.js').CameraPose} pose カメラの姿勢（書き換えない）
 * @param {number} x 論理座標の x（有限の数値。検証は呼び出し側）
 * @param {number} y 論理座標の y（有限の数値。検証は呼び出し側）
 * @returns {{x: number, y: number}|null} 地面の地図の座標（新しいオブジェクト）。地面が映っていなければ null
 */
export function groundAt(pose, x, y) {
  const { position, forward, up, right, near, far, pixelScale: k } = pose;
  const sx = x - pose.width / 2;
  const sy = pose.height / 2 - y;
  const rx = right.x * sx + up.x * sy;
  const ry = right.y * sx + up.y * sy;
  const rz = right.z * sx + up.z * sy;
  let origin;
  let dir;
  if (pose.projection === PERSPECTIVE) {
    origin = position;
    dir = { x: forward.x + rx * k, y: forward.y + ry * k, z: forward.z + rz * k };
  } else {
    origin = { x: position.x + rx * k, y: position.y + ry * k, z: position.z + rz * k };
    dir = forward;
  }
  if (!(dir.y < 0)) return null;
  const t = (GROUND_Y - origin.y) / dir.y;
  if (t < near || t > far) return null;
  return worldToMap(origin.x + dir.x * t, GROUND_Y, origin.z + dir.z * t);
}
