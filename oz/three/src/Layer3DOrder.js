/**
 * @fileoverview 責務: 3D の層の描く順の決まり（地面は置いた順、その後に立て看板をカメラから遠い順・地図の y の小さい順・置いた順）の比べ方だけを持つ。
 * Three.js を import しない（Node.js のテストで読み込めるように）。
 */

/*
 * 描く順の決まりの全体（後に描くものが手前に重なる。深さの比べ（depth test）は使わず、Three.js の `renderOrder` だけで決める）:
 *  1. 地面（単色・画像）は置いた順。番号は `Layer3DView` が置いた順に振る。
 *  2. その後に立て看板。番号（`renderOrder`）は `Layer3DBillboards.prepare` が毎フレーム、この
 *     ファイルの `compareBillboards` で並べて振る。立て看板どうしは次の順で比べる。
 *     - カメラに近い方が手前（後に描く）。
 *     - 近さが同じなら、地図の y が大きい方が手前。
 *     - y も同じなら、置いた順で後の方が手前。
 * 真上からの見下ろしでは近さが全員同じなので、y の順（2D でよくある並べ方）になる。
 * カメラを倒しても同じ比べ方のまま使える。
 */

/**
 * カメラからの近さを丸める単位の逆数（1/1000 単位に丸めて比べる）。
 * 理由: カメラの向きは回転から求めるので、真上からでも各足元の近さに 1e-13 ほどの誤差が乗る。
 * そのまま比べると y の順が崩れてフレームごとに入れ替わるおそれがあるため、丸めてから比べる。
 * 真上からの近さは、どの足元も同じ値に丸まる。
 * @type {number}
 */
export const DEPTH_KEY_SCALE = 1000;

/**
 * 3 次元の点またはベクトル。
 * @typedef {Object} Vec3Like
 * @property {number} x
 * @property {number} y
 * @property {number} z
 */

/**
 * 立て看板を並べるときの比べる値の組。
 * @typedef {Object} BillboardSortKey
 * @property {number} depthKey `depthKey(viewDepth(...))` の値（大きいほど遠い）
 * @property {number} y 足元の地図の y
 * @property {number} seq 置いた順の番号（小さいほど先に置いた）
 */

/**
 * カメラの向きに沿った近さ（大きいほど遠い）を求める。(point − cameraPosition) · direction。
 * @param {Vec3Like} point 調べる点（足元の 3D の位置）
 * @param {Vec3Like} cameraPosition カメラの位置
 * @param {Vec3Like} direction カメラの向き（見ている方向の単位ベクトル）
 * @returns {number} カメラの向きに沿った距離
 */
export function viewDepth(point, cameraPosition, direction) {
  return (
    (point.x - cameraPosition.x) * direction.x +
    (point.y - cameraPosition.y) * direction.y +
    (point.z - cameraPosition.z) * direction.z
  );
}

/**
 * 近さを 1/DEPTH_KEY_SCALE 単位に丸めた整数にする（比べる用）。
 * @param {number} depth `viewDepth` の値
 * @returns {number} 丸めた値
 */
export function depthKey(depth) {
  return Math.round(depth * DEPTH_KEY_SCALE);
}

/**
 * 立て看板どうしを描く順に並べるための比べ関数（`Array.prototype.sort` に渡す）。
 * 負なら a を先（奥）に描く。遠い方が先、近さが同じなら y の小さい方が先、y も同じなら番号の小さい方が先。
 * 全順序なので、同じ入力からは毎フレーム同じ並びになる。
 * @param {BillboardSortKey} a
 * @param {BillboardSortKey} b
 * @returns {number} 比べた結果
 */
export function compareBillboards(a, b) {
  if (a.depthKey !== b.depthKey) return b.depthKey - a.depthKey;
  if (a.y !== b.y) return a.y - b.y;
  return a.seq - b.seq;
}
