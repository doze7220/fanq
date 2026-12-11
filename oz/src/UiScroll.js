/**
 * 責務: スクロールする領域の設定の検証、中の部品の追加と並び、visible による中の部品の出し分け、スクロールの位置の計算とその位置での中の部品の作り直し、領域による当たり判定、押下の終わり（ジェスチャへの依頼）、位置の表示の形の計算、
 * 帯を押したときのつまみのドラッグ（つかんだ位置の保持と、指の位置からのスクロールの位置の計算）、描くための情報。
 * Canvas の操作とタップとドラッグの区別の中身は行わず、UiSpec・UiMetrics・UiRect・UiPartKinds・UiScrollGesture だけを import する。
 */

import {
  isPlainObject,
  checkNoExtra,
  checkFinite,
  checkPositive,
  checkFunction,
  readVisible,
} from './UiSpec.js';
import { SCROLL_BAR_WIDTH, SCROLL_THUMB_MIN_LENGTH } from './UiMetrics.js';
import { containsPoint, intersectRect } from './UiRect.js';
import { PART_KINDS } from './UiPartKinds.js';
import { UiScrollGesture } from './UiScrollGesture.js';

/**
 * 論理座標の矩形。
 * @typedef {import('./UiRect.js').UiRectangle} UiRectangle
 */

/**
 * 検証済みのスクロールする領域の設定。
 * @typedef {Object} ScrollSpec
 * @property {number} x 窓の内側の左上を原点とする x
 * @property {number} y 窓の内側の左上を原点とする y
 * @property {number} width 幅
 * @property {number} height 見せる範囲の高さ
 * @property {(() => *) | null} visible 出すかを返す関数。無ければ null（常に出る）
 */

/**
 * 描く関数に渡すスクロールする領域の情報（座標は画面の論理座標）。
 * @typedef {Object} ScrollInfo
 * @property {number} x 領域の矩形の左端
 * @property {number} y 領域の矩形の上端
 * @property {number} width 領域の矩形の幅
 * @property {number} height 領域の矩形の高さ
 * @property {number} scrollY スクロールの位置（0 が上端）
 * @property {number} contentHeight 中身の高さ
 * @property {boolean} scrollable スクロールできるか
 * @property {boolean} dragging スクロールのドラッグ中か（中身のドラッグが距離 20 を越えてから離すまでと、位置の表示の帯を押してから離すまで。つまみが動かせない高さでも真。区別しない）
 * @property {number} textSize 文字の大きさ
 */

/**
 * 描く関数に渡す位置の表示の情報（座標は画面の論理座標）。
 * @typedef {Object} ScrollBarInfo
 * @property {number} x 帯の左端
 * @property {number} y 帯の上端
 * @property {number} width 帯の幅
 * @property {number} height 帯の高さ
 * @property {UiRectangle} thumb つまみの矩形
 * @property {number} scrollY スクロールの位置
 * @property {number} contentHeight 中身の高さ
 * @property {boolean} dragging スクロールのドラッグ中か（中身のドラッグが距離 20 を越えてから離すまでと、位置の表示の帯を押してから離すまで。つまみが動かせない高さでも真。区別しない）
 */

/**
 * 窓の view() に入れる、スクロールする領域の描く情報。
 * @typedef {Object} ScrollView
 * @property {'scroll'} kind 常に 'scroll'
 * @property {ScrollInfo} info 領域の地・枠の情報
 * @property {Array<{kind: string, info: Object}>} parts 領域の矩形と重なる中の部品の情報（足した順。隠した中の部品は含まない）
 * @property {ScrollBarInfo | null} scrollBar 位置の表示の情報（スクロールできるときだけ。できなければ null）
 */

/**
 * 中の部品の並びの1つ。
 * @typedef {Object} UiScrollChild
 * @property {Object} part 部品
 * @property {UiRectangle} rect 今のスクロールの位置での画面の矩形
 * @property {(() => *) | null} visibleFn 出すかを返す関数。無ければ null（常に出る。#visible とは別のもの）
 */

/**
 * 位置の表示の形（座標は画面の論理座標）。
 * @typedef {Object} BarShape
 * @property {UiRectangle} bar 帯の矩形
 * @property {UiRectangle} thumb つまみの矩形
 * @property {number} travel つまみの動ける幅（領域の高さ - つまみの長さ。0 以上。0 なら動かせない）
 * @property {number} maxScroll スクロールの位置の最大（中身の高さ - 領域の高さ。正）
 */

/** スクロールする領域の設定で使ってよい項目名の一覧。これ以外の項目名はエラーにする。 */
const ALLOWED = ['x', 'y', 'width', 'height', 'visible'];

/**
 * 窓・タブの addScroll に渡された設定を検証して返す（x・y・width・height は必須、visible は任意）。
 * @param {*} spec 利用側から渡された設定オブジェクト
 * @param {string} prefix エラー文の先頭（例: '[oz] 窓の addScroll:'）
 * @returns {ScrollSpec} 検証済みの設定
 * @throws {Error} 設定が正しくないとき
 */
export function validateScrollSpec(spec, prefix) {
  if (!isPlainObject(spec)) {
    throw new Error(`${prefix} spec (スクロールする領域の設定オブジェクト) が渡されていません`);
  }
  checkNoExtra(spec, ALLOWED, 'spec', prefix);
  checkFinite(spec.x, 'x', prefix);
  checkFinite(spec.y, 'y', prefix);
  checkPositive(spec.width, 'width', prefix);
  checkPositive(spec.height, 'height', prefix);
  if (spec.visible !== undefined) checkFunction(spec.visible, 'visible', prefix);
  return {
    x: spec.x,
    y: spec.y,
    width: spec.width,
    height: spec.height,
    visible: spec.visible === undefined ? null : spec.visible,
  };
}

/**
 * スクロールする領域（部品）。中に5種類の部品を並べ、縦にずらせる。スクロールの位置が変わるたびに中の部品を作り直す。
 */
export class UiScroll {
  #rect;
  #visible;
  #scrollY = 0;
  #contentHeight;
  /** 中の部品の検証済みの設定と作り方の並び（足した順）。 */
  #items = [];
  /** 今のスクロールの位置での中の部品の並び（#items と同じ順。型 UiScrollChild。画面の矩形と visibleFn を含む）。 */
  #children = [];
  #gesture;
  /** つまみのドラッグ中の、つかんだ位置（つまみの上端から指までの縦の距離）。ドラッグ中でなければ null。 */
  #thumbGrab = null;

  /**
   * @param {Object} params
   * @param {UiRectangle} params.rect 画面の論理座標の領域の矩形
   * @param {UiRectangle} params.clipRect 窓の内側の矩形（見える範囲を求めるのに使う）
   */
  constructor({ rect, clipRect }) {
    this.#rect = rect;
    this.#visible = intersectRect(rect, clipRect);
    this.#contentHeight = rect.height;
    this.#gesture = new UiScrollGesture({
      scrollBy: (dy) => this.#scrollBy(dy),
      cancel: () => this.#rebuild(),
    });
  }

  /**
   * 部品の種類の名前。
   * @type {string}
   */
  get kind() {
    return 'scroll';
  }

  /**
   * ボタンを領域の中に足す。
   * @param {Object} spec ボタンの設定
   * @returns {void}
   * @throws {Error} 設定が正しくないとき（部品は足されない）
   */
  addButton(spec) {
    this.#addPart('addButton', spec);
  }

  /**
   * 数値・文字の表示を領域の中に足す。
   * @param {Object} spec 表示の設定
   * @returns {void}
   * @throws {Error} 設定が正しくないとき（部品は足されない）
   */
  addValue(spec) {
    this.#addPart('addValue', spec);
  }

  /**
   * チェックボックスを領域の中に足す。
   * @param {Object} spec チェックボックスの設定
   * @returns {void}
   * @throws {Error} 設定が正しくないとき（部品は足されない）
   */
  addCheckbox(spec) {
    this.#addPart('addCheckbox', spec);
  }

  /**
   * スライダーを領域の中に足す。
   * @param {Object} spec スライダーの設定
   * @returns {void}
   * @throws {Error} 設定が正しくないとき（部品は足されない）
   */
  addSlider(spec) {
    this.#addPart('addSlider', spec);
  }

  /**
   * 選択肢の列を領域の中に足す。
   * @param {Object} spec 選択肢の列の設定
   * @returns {void}
   * @throws {Error} 設定が正しくないとき（部品は足されない）
   */
  addChoices(spec) {
    this.#addPart('addChoices', spec);
  }

  /**
   * タブの列は領域に入れられない。必ずエラーにする（設定は調べない）。
   * @returns {never}
   * @throws {Error} 常に
   */
  addTabs() {
    throw new Error('[oz] スクロールする領域の addTabs: タブの列はスクロールする領域に入れられません');
  }

  /**
   * スクロールする領域は領域に入れられない。必ずエラーにする（設定は調べない）。
   * @returns {never}
   * @throws {Error} 常に
   */
  addScroll() {
    throw new Error(
      '[oz] スクロールする領域の addScroll: スクロールする領域はスクロールする領域に入れられません',
    );
  }

  /**
   * 5種類の部品のどれかを、検証して中身の高さを更新し、今のスクロールの位置で作って並びに足す。
   * @param {string} op 足す操作の名前（PART_KINDS のキー）
   * @param {Object} spec 部品の設定
   * @returns {void}
   * @throws {Error} 設定が正しくないとき（部品は足されない）
   */
  #addPart(op, spec) {
    const kind = PART_KINDS[op];
    const s = kind.validate(spec, `[oz] スクロールする領域の ${op}:`);
    this.#contentHeight = Math.max(this.#contentHeight, s.y + s.height);
    const item = { kind, s };
    this.#items.push(item);
    this.#children.push(this.#create(item));
  }

  /**
   * 中の部品1つを、今のスクロールの位置での画面の矩形と当たりの矩形で作る。
   * @param {{kind: Object, s: Object}} item 検証済みの設定と作り方
   * @returns {UiScrollChild} 部品、画面の矩形、出すかを返す関数
   */
  #create(item) {
    const { s } = item;
    const rect = {
      x: this.#rect.x + s.x,
      y: this.#rect.y + s.y - this.#scrollY,
      width: s.width,
      height: s.height,
    };
    const hitRect = intersectRect(rect, this.#visible);
    return { part: item.kind.create(s, rect, hitRect), rect, visibleFn: s.visible };
  }

  /**
   * 中の部品をすべて、今のスクロールの位置で新しく作り直す（押されている状態は消える）。
   * @returns {void}
   */
  #rebuild() {
    this.#children = this.#items.map((item) => this.#create(item));
  }

  /**
   * スクロールの位置を dy だけ動かす（#scrollTo を呼ぶ。上端・下端で止まる）。
   * @param {number} dy 動かす量（正で下へ）
   * @returns {void}
   */
  #scrollBy(dy) {
    this.#scrollTo(this.#scrollY + dy);
  }

  /**
   * 位置の表示の形（帯・つまみ・動ける幅・スクロールの最大）を求める。view() とつまみのドラッグが共有する。
   * 状態を変えず、利用側の関数も呼ばない。呼ぶたびに新しい矩形を作る。
   * @returns {BarShape | null} スクロールできないときは null
   */
  #barShape() {
    const rect = this.#rect;
    const height = rect.height;
    const contentHeight = this.#contentHeight;
    if (!(contentHeight - height > 0)) return null;
    const thumbH = Math.min(
      height,
      Math.max(SCROLL_THUMB_MIN_LENGTH, (height * height) / contentHeight),
    );
    const thumbY = rect.y + ((height - thumbH) * this.#scrollY) / (contentHeight - height);
    const barX = rect.x + rect.width - SCROLL_BAR_WIDTH;
    return {
      bar: { x: barX, y: rect.y, width: SCROLL_BAR_WIDTH, height },
      thumb: { x: barX, y: thumbY, width: SCROLL_BAR_WIDTH, height: thumbH },
      travel: height - thumbH,
      maxScroll: contentHeight - height,
    };
  }

  /**
   * スクロールの位置を target にする（0〜最大に収める）。変わったときだけ中の部品を作り直す。
   * @param {number} target 目標のスクロールの位置
   * @returns {void}
   */
  #scrollTo(target) {
    const max = Math.max(0, this.#contentHeight - this.#rect.height);
    const next = Math.min(max, Math.max(0, target));
    if (next !== this.#scrollY) {
      this.#scrollY = next;
      this.#rebuild();
    }
  }

  /**
   * ホイールで回した量だけスクロールの位置を動かす（上端・下端で止まる。変わったときだけ中の部品を作り直す）。
   * 中の部品の onPress・read・write・label・visible は呼ばない。押している最中には呼ばない（窓が押下を持っている間は窓が呼ばない）。
   * @param {number} dy 動かす量（論理座標。正で下。有限で 0 でないことは窓が確かめる）
   * @returns {void}
   */
  wheelBy(dy) {
    this.#scrollBy(dy);
  }

  /**
   * 点が見える範囲（領域の矩形と窓の内側の重なり）に入っているか。
   * @param {number} x 画面の論理座標の x
   * @param {number} y 画面の論理座標の y
   * @returns {boolean} 入っていれば true
   */
  hitTest(x, y) {
    return containsPoint(this.#visible, x, y);
  }

  /**
   * 押し始め。見える範囲の中なら、押した位置のいちばん上の出ている中の部品（隠した部品は飛ばす）を探してジェスチャに渡し、持ち主になる。
   * スクロールできるときに位置の表示の帯を押したときは、中の部品を探さず（その visible も呼ばず）、ジェスチャにも渡さず、
   * 押した瞬間からつまみのドラッグになる（持ち主になる）。
   * @param {number} x 画面の論理座標の x
   * @param {number} y 画面の論理座標の y
   * @returns {boolean} 持ち主になるなら true
   */
  pointerDown(x, y) {
    if (!this.hitTest(x, y)) return false;
    const shape = this.#barShape();
    if (shape !== null && containsPoint(shape.bar, x, y)) {
      this.#startThumbDrag(shape, x, y);
      return true;
    }
    let found = null;
    for (let i = this.#children.length - 1; i >= 0; i--) {
      const c = this.#children[i];
      if (c.part.hitTest(x, y) && readVisible(c.visibleFn)) {
        found = c;
        break;
      }
    }
    // 押した位置の部品が数値・文字の表示・押せないボタンでも shown は渡す（隠れたら押下を終える）。部品が無ければ null。
    const shown =
      found === null || found.visibleFn === null ? null : () => readVisible(found.visibleFn);
    this.#gesture.down(x, y, found === null ? null : found.part, shown);
    return true;
  }

  /**
   * つまみのドラッグを始める。つまみの上を押したときはつかんだ位置を覚えるだけ（スクロールの位置は変えない）。
   * 帯のつまみ以外を押したときは、つかんだ位置をつまみの中心にして、押した瞬間につまみの中心が押した位置へ来るように移す。
   * つまみが動かせないとき（帯と同じ長さ）は、つかんだ位置を覚えるだけで位置は変えない。
   * @param {BarShape} shape 今の位置の表示の形
   * @param {number} x 画面の論理座標の x（つまみの当たりの判定にだけ使う。帯とつまみは横の範囲が同じ）
   * @param {number} y 画面の論理座標の y
   * @returns {void}
   */
  #startThumbDrag(shape, x, y) {
    if (containsPoint(shape.thumb, x, y)) {
      this.#thumbGrab = y - shape.thumb.y;
    } else {
      this.#thumbGrab = shape.thumb.height / 2;
      this.#thumbTo(y);
    }
  }

  /**
   * 指の縦の位置からスクロールの位置を決める。位置の表示の式（つまみの上端 = 領域の y + 動ける幅 × scrollY / 最大）を逆にたどり、
   * 帯の範囲（0〜1）に収める。スクロールできないとき・つまみが動かせないときは何もしない。横の位置は使わない。
   * @param {number} y 画面の論理座標の y
   * @returns {void}
   */
  #thumbTo(y) {
    const shape = this.#barShape();
    if (shape === null || shape.travel <= 0) return;
    const r = Math.min(1, Math.max(0, (y - this.#thumbGrab - this.#rect.y) / shape.travel));
    this.#scrollTo(r * shape.maxScroll);
  }

  /**
   * 押下の取り消し（領域が隠れたとき、窓が呼ぶ）。つまみのドラッグも終え、ジェスチャに依頼する。
   * @returns {void}
   */
  pointerCancel() {
    this.#thumbGrab = null;
    this.#gesture.abort();
  }

  /**
   * 押している間の移動。つまみのドラッグ中ならつまみを動かし、そうでなければジェスチャに渡す。
   * @param {number} x 画面の論理座標の x
   * @param {number} y 画面の論理座標の y
   * @returns {void}
   */
  pointerMove(x, y) {
    if (this.#thumbGrab !== null) {
      this.#thumbTo(y);
      return;
    }
    this.#gesture.move(x, y);
  }

  /**
   * 離したとき。つまみのドラッグ中ならそこで終える（位置は動かさない）。そうでなければジェスチャに渡す。
   * @param {number} x 画面の論理座標の x
   * @param {number} y 画面の論理座標の y
   * @returns {void}
   */
  pointerUp(x, y) {
    if (this.#thumbGrab !== null) {
      this.#thumbGrab = null;
      return;
    }
    this.#gesture.up(x, y);
  }

  /**
   * 描くための情報を毎回新しく作る（状態は変えない。visible は領域の矩形と重なる中の部品についてだけ呼ぶ）。
   * @param {number} textSize 文字の大きさ
   * @returns {ScrollView} 領域の情報、領域の矩形と重なる中の部品の情報、位置の表示の情報
   */
  view(textSize) {
    const rect = this.#rect;
    const height = rect.height;
    const contentHeight = this.#contentHeight;
    const scrollable = contentHeight - height > 0;
    const dragging = this.#thumbGrab !== null || this.#gesture.dragging;
    const parts = [];
    for (const child of this.#children) {
      const o = intersectRect(child.rect, rect);
      if (o.width > 0 && o.height > 0 && readVisible(child.visibleFn)) {
        parts.push({ kind: child.part.kind, info: child.part.info(textSize) });
      }
    }
    const shape = this.#barShape();
    const scrollBar =
      shape === null
        ? null
        : {
            x: shape.bar.x,
            y: shape.bar.y,
            width: shape.bar.width,
            height: shape.bar.height,
            thumb: shape.thumb,
            scrollY: this.#scrollY,
            contentHeight,
            dragging,
          };
    return {
      kind: 'scroll',
      info: {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height,
        scrollY: this.#scrollY,
        contentHeight,
        scrollable,
        dragging,
        textSize,
      },
      parts,
      scrollBar,
    };
  }
}
