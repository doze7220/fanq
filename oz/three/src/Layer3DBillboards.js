/**
 * @fileoverview 責務: 立て看板の一覧（置いた順の番号）を持ち、毎フレーム描く前に各立て看板の形・位置・向きを合わせ、
 * 描く順の決まりどおりに renderOrder を割り当てる。
 */
import { Vector3 } from 'three';
import { Layer3DBillboard } from './Layer3DBillboard.js';
import { compareBillboards, depthKey, viewDepth } from './Layer3DOrder.js';

/**
 * 立て看板の一覧。
 * 立て看板の番号（置いた順）は `add` が 0 から順に振る。シーンへの追加は呼び出し側（Layer3DView）が行う。
 * 描く順の決まりは Layer3DOrder.js の先頭のコメントのとおり（地面の後に、遠い順・y の小さい順・置いた順）。
 */
export class Layer3DBillboards {
  /** 空の一覧を作る。 */
  constructor() {
    /** @private @type {Layer3DBillboard[]} 置いた順 */
    this._items = [];
    /** @private @type {Vector3} カメラの向きの作業用 */
    this._direction = new Vector3();
  }

  /**
   * 立て看板を作って一覧に足す（置いた順の番号を振る）。シーンへは足さない。
   * @param {import('./Layer3DBillboard.js').BillboardSpec} spec 検証済みの設定
   * @param {import('three').Material} material この立て看板だけの材質（テクスチャは画像ごとに共有される）
   * @returns {Layer3DBillboard} 作った立て看板
   */
  add(spec, material) {
    const billboard = new Layer3DBillboard(spec, material, this._items.length);
    this._items.push(billboard);
    return billboard;
  }

  /**
   * 毎フレーム、描く前に呼ぶ。各立て看板の `sync(camera)` で形・位置・向きを合わせ、
   * カメラの位置と向きから各足元の近さ（`viewDepth` → `depthKey`）を求め、`compareBillboards` で並べて、
   * `renderOrder = firstRenderOrder + 並びの番号` を割り当てる（番号は並びの順に 1 ずつ。地面の番号の続き）。
   * 状態（renderOrder・形・位置）を変えるので、描画の中ではなく、描く前のここで行う。
   * 呼ぶのは、カメラの位置・向きを決め終えた後（`getWorldDirection` が `matrixWorld` を更新し、`sync` が `camera.quaternion` を写すため）。
   * カメラは親を持たないこと（`camera.position`・`camera.quaternion` がそのままワールドの値）を前提にする。
   * @param {import('three').Camera} camera 描くカメラ
   * @param {number} firstRenderOrder 立て看板に割り当てる最初の番号（地面の数）
   * @returns {void}
   */
  prepare(camera, firstRenderOrder) {
    const items = this._items;
    if (items.length === 0) return;
    const direction = camera.getWorldDirection(this._direction);
    const keys = items.map((billboard) => {
      billboard.sync(camera);
      return {
        depthKey: depthKey(viewDepth(billboard.worldPosition, camera.position, direction)),
        y: billboard.mapY,
        seq: billboard.seq,
        billboard,
      };
    });
    keys.sort(compareBillboards);
    for (let i = 0; i < keys.length; i++) {
      keys[i].billboard.mesh.renderOrder = firstRenderOrder + i;
    }
  }
}
