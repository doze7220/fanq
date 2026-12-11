/**
 * @fileoverview 責務: 立て看板1枚の Three.js の物体と状態（画像・コマ・反転・足元・置いた順の番号・見え方）を持ち、
 * 描く前に形・位置・向きを合わせる。引数の検証はしない。
 */
import { Mesh, PlaneGeometry } from 'three';
import { mapToWorld } from './Layer3DCoords.js';
import { billboardQuad } from './Layer3DFrame.js';
import { Layer3DLook } from './Layer3DLook.js';

/**
 * 立て看板の設定（検証済みのもの）。
 * @typedef {object} BillboardSpec
 * @property {{width: number, height: number}} image Assets.image(名前) が返す画像（width・height は 1 以上の整数）
 * @property {import('./Layer3DFrame.js').FrameRect} frame コマ（画像の中の左上と幅・高さ）
 * @property {number} x 足元の地図の x
 * @property {number} y 足元の地図の y
 * @property {boolean} flipped 左右を反転するか
 */

/**
 * 立て看板1枚。画像の 1 画素 = 地図の 1 単位の大きさで、常にカメラの面に平行に立つ（カメラのほうを向く）。
 * 立て看板の中の座標は、原点が足元、X はカメラの右、Y はカメラの上。
 * 形（四隅の位置と読み取り位置）は、コマ・反転が変わったときだけ `sync` で書き直す。位置と向きは毎回合わせる。
 * 引数の検証は呼び出し側（Layer3D）が済ませている前提。
 */
export class Layer3DBillboard {
  /**
   * コマは写さずそのまま持つ。呼び出し側（Layer3D.js）が写したものを受け取る。
   * @param {BillboardSpec} spec 立て看板の設定
   * @param {import('three').Material} material この立て看板だけの材質（Layer3DMaterials.imageMaterial が呼ぶたびに新しく返す。テクスチャは画像ごとに共有される）
   * @param {number} seq 置いた順の番号（描く順の最後の決め手。小さいほど先に置いた）
   */
  constructor({ image, frame, x, y, flipped }, material, seq) {
    /** @private @type {number} 画像の幅 */
    this._imageWidth = image.width;
    /** @private @type {number} 画像の高さ */
    this._imageHeight = image.height;
    /** @private @type {import('./Layer3DFrame.js').FrameRect} */
    this._frame = frame;
    /** @private @type {boolean} */
    this._flipped = flipped;
    /** @private @type {number} */
    this._mapX = x;
    /** @private @type {number} */
    this._mapY = y;
    /** @private @type {number} */
    this._seq = seq;
    /** @private @type {boolean} 形の更新が要る印 */
    this._shapeDirty = true;
    /** @private @type {{x: number, y: number, z: number}} */
    this._worldPosition = mapToWorld(x, y);
    /** @private @type {Mesh} ジオメトリも材質も立て看板ごと（テクスチャは画像ごとに共有） */
    this._mesh = new Mesh(new PlaneGeometry(1, 1), material);
    /** @private @type {Layer3DLook} 不透明度・隠すと、描く部分の有無を物体の表示に書く */
    this._look = new Layer3DLook(this._mesh);
  }

  /**
   * コマを切り替える。コマが今と違うときだけ形の更新の印を立てる。
   * コマは写さずそのまま持つ。呼び出し側（Layer3DHandles.js の createBillboardHandle）が写したものを受け取る。
   * @param {import('./Layer3DFrame.js').FrameRect} frame 新しいコマ
   * @returns {void}
   */
  setFrame(frame) {
    const f = this._frame;
    if (f.x === frame.x && f.y === frame.y && f.width === frame.width && f.height === frame.height) return;
    this._frame = frame;
    this._shapeDirty = true;
  }

  /**
   * 左右の反転を切り替える。今と違うときだけ形の更新の印を立てる。
   * @param {boolean} flipped true なら反転
   * @returns {void}
   */
  setFlipped(flipped) {
    if (this._flipped === flipped) return;
    this._flipped = flipped;
    this._shapeDirty = true;
  }

  /**
   * 足元の位置を変える。
   * @param {number} x 足元の地図の x
   * @param {number} y 足元の地図の y
   * @returns {void}
   */
  setPosition(x, y) {
    this._mapX = x;
    this._mapY = y;
    this._worldPosition = mapToWorld(x, y);
  }

  /**
   * 描く前に、形・位置・向きを合わせる。
   * 形の更新の印があれば、`billboardQuad` の結果を位置とUVの属性に書き直し、描く部分の有無を見え方
   * （`Layer3DLook.setDrawable`）に伝える（描く部分が無ければ物体は描かれない）。
   * これは描画の中（`Layer3DView.render` の最初の `Layer3DBillboards.prepare`）から呼ばれて見え方の状態を変える例外で、
   * 描く部分の有無はコマの形を書き直すときに決まるため、形の書き直しと同じく `prepare` の描く前の準備として、
   * 描画先に描く前に行う（`prepare` が描画の中で状態を変えるのと同じ理由）。ゲームが決める不透明度・隠すの値は変えない。
   * 位置は足元の 3D の位置、向きはカメラの向き（quaternion）と同じにして、カメラの面に平行に立たせる。
   * カメラは親を持たず、`camera.quaternion` がそのままワールドの向きであることを前提にする。
   * @param {import('three').Camera} camera 描くカメラ
   * @returns {void}
   */
  sync(camera) {
    const mesh = this._mesh;
    if (this._shapeDirty) {
      this._shapeDirty = false;
      const quad = billboardQuad(this._imageWidth, this._imageHeight, this._frame, this._flipped);
      if (quad === null) {
        this._look.setDrawable(false);
      } else {
        const geometry = mesh.geometry;
        const position = geometry.attributes.position;
        const uv = geometry.attributes.uv;
        for (let i = 0; i < 4; i++) {
          position.setXYZ(i, quad.positions[i * 2], quad.positions[i * 2 + 1], 0);
          uv.setXY(i, quad.uvs[i * 2], quad.uvs[i * 2 + 1]);
        }
        position.needsUpdate = true;
        uv.needsUpdate = true;
        // 視錐台の外を省く判定が古い範囲を使わないように、形を変えたら作り直す。
        geometry.computeBoundingSphere();
        this._look.setDrawable(true);
      }
    }
    const p = this._worldPosition;
    mesh.position.set(p.x, p.y, p.z);
    mesh.quaternion.copy(camera.quaternion);
  }

  /**
   * @returns {number} 足元の地図の y（描く順の比べに使う）
   */
  get mapY() {
    return this._mapY;
  }

  /**
   * @returns {number} 置いた順の番号
   */
  get seq() {
    return this._seq;
  }

  /**
   * @returns {{x: number, y: number, z: number}} 足元の 3D の位置（描く順の近さの計算に使う。書き換えない）
   */
  get worldPosition() {
    return this._worldPosition;
  }

  /**
   * @returns {Layer3DLook} この立て看板の見え方（不透明度・隠す。操作の物とビューの tick が使う）
   */
  get look() {
    return this._look;
  }

  /**
   * @returns {Mesh} シーンに足す物体
   */
  get mesh() {
    return this._mesh;
  }
}
