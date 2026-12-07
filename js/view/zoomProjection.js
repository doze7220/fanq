/**
 * 責務: ズームの見せ方の計算（二人の位置の補間・カメラ・倍率・地面のつぶれ方・透明度・街のドットから画面の位置への写し方・時間の割り振り）。
 * oz を import しない（js/tuning.js だけ。test/ から読む）。描かない。ルールの状態を読まない。
 */
import { PIXEL, BATTLE_VIEW, SCREEN, ZOOM } from '../tuning.js';

/**
 * 1コマのズームの値。街のドット（wx, wy）を画面の論理座標のピクセルへ写すための値。
 * @typedef {object} ZoomFrame
 * @property {number} scale 横（と立て看板）の 1 ドットあたりの論理座標のピクセル
 * @property {number} squash 地面の縦のつぶれ方（1 でつぶれない）
 * @property {number} anchorX つぶす中心（origin）が来る画面の x（論理座標のピクセル）
 * @property {number} anchorY つぶす中心（origin）が来る画面の y（論理座標のピクセル）
 * @property {number} originX つぶす中心の街の x（ドット。舞台の townOrigin.x：映す範囲の左端）
 * @property {number} originY つぶす中心の街の y（ドット。舞台の townOrigin.y：そろえた縦の位置）
 * @property {number} fadeAlpha 屋根と手前の立て看板の透明度（0〜1）
 */

/**
 * 二人の位置の組（並び直した位置・戻りのズームの補間の端）。座標は街のドット。
 * @typedef {{ player: { x: number, y: number }, opponent: { x: number, y: number } }} LineUp
 */

/**
 * 値を 0〜1 に収める。
 * @param {number} v 値
 * @returns {number} 0〜1 に収めた値
 */
function clamp01(v) {
  return Math.min(1, Math.max(0, v));
}

/**
 * 0〜1 の進み具合をなめらかにする（始まりと終わりがゆっくり）。0 → 0、1 → 1。
 * @param {number} t 進み具合（0〜1）
 * @returns {number} なめらかにした進み具合
 */
function smooth(t) {
  return t * t * (3 - 2 * t);
}

/**
 * 始まりの位置から終わりの位置まで、直線で補間した二人の位置と、そこまで歩いた距離を求める。
 * 並び直し（街 → 戦闘）にも、戻りのズームの位置の補間にも使う。並び直した位置は舞台の値から呼ぶ側が求める。
 * @param {LineUp} start 始まりの位置（街のドット）
 * @param {LineUp} lineUp 終わりの位置（街のドット）
 * @param {number} u 補間の進み具合（並び直しではその進み具合、戻りのズームではズームの進み具合。0〜1。範囲外は収める）
 * @returns {{ player: { x: number, y: number, walked: number }, opponent: { x: number, y: number, walked: number } }} 補間した位置と歩いた距離（ドット）
 */
export function lerpLineUp(start, lineUp, u) {
  const k = clamp01(u);
  /**
   * 1人分を補間する。
   * @param {{ x: number, y: number }} from 始まりの位置
   * @param {{ x: number, y: number }} to 終わりの位置
   * @returns {{ x: number, y: number, walked: number }} 位置と歩いた距離
   */
  const one = (from, to) => {
    const x = from.x + (to.x - from.x) * k;
    const y = from.y + (to.y - from.y) * k;
    return { x, y, walked: Math.hypot(x - from.x, y - from.y) };
  };
  return {
    player: one(start.player, lineUp.player),
    opponent: one(start.opponent, lineUp.opponent),
  };
}

/**
 * ズームのつなぎの経過時間を、並び直しの進み具合・ズームの進み具合・終わったかに割り振る。
 * 'in'（街 → 戦闘）は並び直し → ズーム（done は lineUpMs + zoomMs）。
 * 'out'（戦闘 → 街）は逆の並び直しをせず、ズームだけ 1 → 0（lineUp は常に 0、done は zoomMs）。
 * @param {number} elapsedMs つなぎを始めてからの経過時間（ミリ秒）
 * @param {'in'|'out'} direction 入る（in）か戻る（out）か
 * @returns {{ lineUp: number, zoom: number, done: boolean }} 並び直しの進み具合（0〜1）・ズームの進み具合（0〜1）・終わったか
 */
export function zoomTimeline(elapsedMs, direction) {
  if (direction === 'in') {
    return {
      lineUp: clamp01(elapsedMs / ZOOM.lineUpMs),
      zoom: clamp01((elapsedMs - ZOOM.lineUpMs) / ZOOM.zoomMs),
      done: elapsedMs >= ZOOM.lineUpMs + ZOOM.zoomMs,
    };
  }
  return {
    zoom: 1 - clamp01(elapsedMs / ZOOM.zoomMs),
    lineUp: 0,
    done: elapsedMs >= ZOOM.zoomMs,
  };
}

/**
 * ズームの進み具合から1コマのズームの値を求める。
 * t = 0 は街の画面と同じ写し方（scale = PIXEL.scale、squash = 1）。
 * t = 1 で origin（舞台の townOrigin）が (0, BATTLE_VIEW.footY × BATTLE_VIEW.scale) に来る。
 * すると街のドット wx の点は (wx − origin.x) × BATTLE_VIEW.scale ＝ 戦闘の画面の x × scale に写り、戦闘の画面と同じになる。
 * t = 0 では origin が打ち消し合い、カメラだけで決まる。
 * 戦闘の画面と位置を合わせる決まりはここだけで持つ。
 * @param {{ camera: { x: number, y: number }, origin: { x: number, y: number }, t: number }} args
 *   camera は街の画面のカメラの位置（街のドット）、origin はつぶす中心（舞台の townOrigin：映す範囲の左端・そろえた縦の位置。街のドット。整数）、t はズームの進み具合（0〜1。範囲外は収める）
 * @returns {ZoomFrame} 1コマのズームの値
 */
export function zoomFrame({ camera, origin, t }) {
  const e = smooth(clamp01(t));
  const scale = PIXEL.scale + (BATTLE_VIEW.scale - PIXEL.scale) * e;
  const pitchDeg = 90 + (ZOOM.lookDownDeg - 90) * e;
  const squash = Math.sin((pitchDeg * Math.PI) / 180);
  const a0x = (origin.x - camera.x) * PIXEL.scale;
  const a0y = (origin.y - camera.y) * PIXEL.scale;
  const a1x = 0;
  const a1y = BATTLE_VIEW.footY * BATTLE_VIEW.scale;
  return {
    scale,
    squash,
    anchorX: a0x + (a1x - a0x) * e,
    anchorY: a0y + (a1y - a0y) * e,
    originX: origin.x,
    originY: origin.y,
    fadeAlpha: 1 - clamp01(e / ZOOM.fadeEndProgress),
  };
}

/**
 * 地面の点（街のドット）を画面の位置（論理座標のピクセル）へ写す。
 * 足元の線（wy = originY）の上は、つぶれ方によらず y = anchorY。
 * @param {ZoomFrame} frame 1コマのズームの値
 * @param {number} wx 街の x（ドット）
 * @param {number} wy 街の y（ドット）
 * @returns {{ x: number, y: number }} 画面の位置（論理座標のピクセル）
 */
export function groundToScreen(frame, wx, wy) {
  return {
    x: frame.anchorX + (wx - frame.originX) * frame.scale,
    y: frame.anchorY + (wy - frame.originY) * frame.scale * frame.squash,
  };
}

/**
 * 地面の四角（街のドット）を画面の四角（論理座標のピクセル）へ写す。
 * 四隅を写してから丸めるので、隣の四角と同じ角は同じ値になりすき間が出にくい。
 * @param {ZoomFrame} frame 1コマのズームの値
 * @param {number} x 四角の左上の街の x（ドット）
 * @param {number} y 四角の左上の街の y（ドット）
 * @param {number} w 四角の幅（ドット）
 * @param {number} h 四角の高さ（ドット）
 * @returns {{ x: number, y: number, w: number, h: number }} 画面の四角（論理座標のピクセル。整数）
 */
export function groundRectToScreen(frame, x, y, w, h) {
  const tl = groundToScreen(frame, x, y);
  const br = groundToScreen(frame, x + w, y + h);
  const sx = Math.round(tl.x);
  const sy = Math.round(tl.y);
  return { x: sx, y: sy, w: Math.round(br.x) - sx, h: Math.round(br.y) - sy };
}

/**
 * 地図の奥の端（地図の上の辺、街の y = 0）が写る画面の y を求める（論理座標のピクセル。整数）。
 * groundRectToScreen が行 0 のマスの上端に使う丸めと同じ値なので、床の上端と空の下端がすき間なく合う。
 * t = 0 では −camera.y × PIXEL.scale で、カメラが地図の中にあれば（cameraOrigin はいつも 0 以上）0 以下になる
 * ＝ズームの始まりの1コマでは空が見えない。
 * t = 1 ではカメラに関わらず BATTLE_VIEW.footY × BATTLE_VIEW.scale − originY × BATTLE_VIEW.scale × sin(ZOOM.lookDownDeg) を丸めた値。
 * 空と地面の境目はここだけで求める（描く側で写し方を数え直さない）。x は y に効かない。
 * @param {ZoomFrame} frame 1コマのズームの値
 * @returns {number} 地図の奥の端が写る画面の y（論理座標のピクセル。整数。0 以下なら画面の上端より上）
 */
export function farEdgeScreenY(frame) {
  return Math.round(groundToScreen(frame, frame.originX, 0).y);
}

/**
 * 立て看板（壁・置き物・人・看板）を描く画面の位置と倍率を求める。立て看板はつぶさない。
 * 位置は drawBakedAt と同じく先に整数ドットにそろえる（始まりの1コマが街の画面と同じになるため）。
 * @param {ZoomFrame} frame 1コマのズームの値
 * @param {number} x 描く基準の街の x（ドット）
 * @param {number} footY 足元の街の y（ドット）
 * @param {number} [liftDots] 描く基準の足元からのずれ（ドット。足元より上に描くものは負）。scale 倍して足す
 * @returns {{ x: number, y: number, scale: number }} 画面の位置（論理座標のピクセル。整数）と倍率
 */
export function billboardPlacement(frame, x, footY, liftDots = 0) {
  const g = groundToScreen(frame, Math.round(x), Math.round(footY));
  return {
    x: Math.round(g.x),
    y: Math.round(g.y + liftDots * frame.scale),
    scale: frame.scale,
  };
}

/**
 * 立て看板の透明度。二人より手前（足元の y が大きい）だけが frame.fadeAlpha、同じ y と奥は 1。
 * 屋根は frame.fadeAlpha をそのまま使う。
 * @param {ZoomFrame} frame 1コマのズームの値
 * @param {number} footY 立て看板の足元の街の y（ドット）
 * @returns {number} 透明度（0〜1）
 */
export function billboardAlpha(frame, footY) {
  return Math.round(footY) > frame.originY ? frame.fadeAlpha : 1;
}

/**
 * 画面に映る地図のマスの範囲を求める（画面の四角を写し方の逆で街のドットに戻す）。範囲は地図の中に収める。
 * @param {ZoomFrame} frame 1コマのズームの値
 * @param {{ cols: number, rows: number, tileDots: number }} map 地図の列数・行数・1マスの一辺（ドット）
 * @returns {{ c0: number, c1: number, r0: number, r1: number }} 列・行の範囲（両端を含む。地図の中）
 */
export function visibleTileRange(frame, { cols, rows, tileDots }) {
  const ky = frame.scale * frame.squash;
  const wx0 = frame.originX + (0 - frame.anchorX) / frame.scale;
  const wx1 = frame.originX + (SCREEN.width - frame.anchorX) / frame.scale;
  const wy0 = frame.originY + (0 - frame.anchorY) / ky;
  const wy1 = frame.originY + (SCREEN.height - frame.anchorY) / ky;
  /**
   * マスの番号を地図の中（0〜max−1）に収める。
   * @param {number} v マスの番号
   * @param {number} max 列数か行数
   * @returns {number} 収めた番号
   */
  const lim = (v, max) => Math.min(max - 1, Math.max(0, v));
  return {
    c0: lim(Math.floor(wx0 / tileDots), cols),
    c1: lim(Math.floor(wx1 / tileDots), cols),
    r0: lim(Math.floor(wy0 / tileDots), rows),
    r1: lim(Math.floor(wy1 / tileDots), rows),
  };
}

/**
 * 立て看板・人の絵が画面の四角と重なるかを調べる（画面の外を描かないための判定）。
 * @param {{ x: number, y: number, scale: number }} placement billboardPlacement の結果
 * @param {{ left: number, top: number, right: number, bottom: number }} box 描く基準からの絵の広がり（ドット。左・上は負）
 * @returns {boolean} 画面と重なるなら true
 */
export function screenBoxVisible(placement, box) {
  const { x, y, scale } = placement;
  return (
    x + box.right * scale > 0 &&
    x + box.left * scale < SCREEN.width &&
    y + box.bottom * scale > 0 &&
    y + box.top * scale < SCREEN.height
  );
}
