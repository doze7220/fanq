/**
 * 責務: 街の地図（ルールのデータ）を読んで、地面（床・屋根）の絵を描き、壁と置き物の立て看板を作る（ズームの1コマの描き方も持つ。値は zoomProjection.js から受け取る）。
 * 地図は読むだけで書き換えず、通れるかの判断はしない（それは js/rules/townMap.js と walkable.js の受け持ち）。
 * 記号の表の ground・part・prop と絵の鍵の対応（townArt.js）はここだけが持つ。
 */
import { VIEW } from '../tuning.js';
import { bakePixelArt, drawBakedAt, drawBakedScaled } from './pixelArt.js';
import { groundRectToScreen, billboardPlacement, screenBoxVisible, visibleTileRange } from './zoomProjection.js';
import { TOWN_PALETTE, TILE_ARTS, WALL_ARTS, DOOR_ARTS, SIGN_ARTS, PROP_ARTS } from './townArt.js';

/**
 * ドット絵の表（鍵 → PixelArt）を、街の共通パレットですべて焼き付ける。
 * @param {Record<string, { rows: string[], anchor: { x: number, y: number } }>} arts ドット絵の表
 * @returns {Record<string, { baked: { draw(ctx: CanvasRenderingContext2D): void, dispose(): void }, art: { rows: string[], anchor: { x: number, y: number } } }>} 鍵 → 焼き付けと元のデータ
 */
function bakeTable(arts) {
  const out = {};
  for (const key of Object.keys(arts)) {
    out[key] = { baked: bakePixelArt(arts[key], TOWN_PALETTE), art: arts[key] };
  }
  return out;
}

/**
 * 絵の表から鍵で引く。無ければ Error を投げる（記号の表と絵の表の書き足し忘れを起動時に止める）。
 * @param {Record<string, object>} table bakeTable の結果
 * @param {string} key 鍵
 * @param {string} what エラーに書く説明
 * @returns {{ baked: { draw(ctx: CanvasRenderingContext2D): void }, art: { rows: string[], anchor: { x: number, y: number } } }} 引いた項目
 * @throws {Error} 鍵が無いとき
 */
function pick(table, key, what) {
  if (!Object.prototype.hasOwnProperty.call(table, key)) {
    throw new Error(`townView: ${what} '${key}' の絵がありません`);
  }
  return table[key];
}

/**
 * 街の描き方。地図から地面（床・屋根）の絵のマスの表と、壁・置き物の立て看板の一覧を1回だけ作る。
 * Engine.start の後（シーンの init）で作り、シーンの destroy で `dispose()` する。
 * 描く順（床 → 立て看板 → 屋根）は、ふつうの街の画面ではシーンが、ズームの1コマでは js/view/zoomView.js が決める。
 * 屋根を立て看板の後に描くのは、建物の裏の帯に入った人を隠すため。
 * 屋根の絵の鍵は 'roof' + 建物名の頭を大文字にしたもの（roofShop・roofDiner・roofMotel）。
 */
export class TownPainter {
  /**
   * 地図を読んで、焼き付けと、マスごとの絵の表と、立て看板の一覧を作る。
   * @param {object} map parseTownMap の結果（読むだけ）
   * @throws {Error} 記号の表の値に対応する絵が無いとき
   */
  constructor(map) {
    this.map = map;
    this.tileDots = map.tileDots;
    this.tiles = bakeTable(TILE_ARTS);
    this.walls = bakeTable(WALL_ARTS);
    this.doors = bakeTable(DOOR_ARTS);
    this.signs = bakeTable(SIGN_ARTS);
    this.props = bakeTable(PROP_ARTS);

    /** @type {(object|null)[][]} 床のマスの絵（床を描かないマスは null）。[row][col] */
    this.floorCells = [];
    /** @type {(object|null)[][]} 屋根のマスの絵（屋根でないマスは null）。[row][col] */
    this.roofCells = [];
    /** @type {import('./depthOrder.js').Billboard[]} 壁と置き物の立て看板（1回だけ作る） */
    this.billboards = [];

    const t = map.tileDots;
    for (let row = 0; row < map.rows; row++) {
      const floorLine = [];
      const roofLine = [];
      for (let col = 0; col < map.cols; col++) {
        const tile = map.tileAt(col, row);
        let floor = null;
        let roof = null;
        if (tile.ground === 'roof') {
          const key = 'roof' + tile.building.charAt(0).toUpperCase() + tile.building.slice(1);
          roof = pick(this.tiles, key, '屋根');
        } else if (tile.ground !== null) {
          floor = pick(this.tiles, tile.ground, '床');
        }
        floorLine.push(floor);
        roofLine.push(roof);
        this.addBillboards(map, tile, col, row, t);
      }
      this.floorCells.push(floorLine);
      this.roofCells.push(roofLine);
    }
  }

  /**
   * 1マスぶんの立て看板（建物の壁の柱・扉の柱と看板・置き物）があれば一覧に足す。
   * 壁・扉の柱は、建物の正面の壁のいちばん下の行のマスだけが、列ごとに1本（footY は建物の下辺）立てる。
   * 扉のマスの列は壁の柱の代わりに扉の柱を立て、別の立て看板として看板を重ねる（makeSignBillboard）。
   * @param {object} map 地図
   * @param {object} tile このマスの記号の表の行
   * @param {number} col 列
   * @param {number} row 行
   * @param {number} t マスの大きさ（ドット）
   * @returns {void}
   */
  addBillboards(map, tile, col, row, t) {
    const cx = col * t + t / 2;
    const footY = (row + 1) * t;
    if (tile.prop !== null) {
      const item = pick(this.props, tile.prop, '置き物');
      this.billboards.push(this.makeBillboard(item, cx, footY));
    }
    if (tile.part === 'wall' || tile.part === 'door') {
      const below = map.tileAt(col, row + 1);
      const continues = below !== null && below.building === tile.building
        && (below.part === 'wall' || below.part === 'door');
      if (continues) return;
      if (tile.part === 'door') {
        const door = pick(this.doors, tile.building, '扉');
        const sign = pick(this.signs, tile.building, '看板');
        this.billboards.push(this.makeBillboard(door, cx, footY));
        this.billboards.push(this.makeSignBillboard(sign, door, cx, footY, t));
      } else {
        this.billboards.push(this.makeBillboard(pick(this.walls, tile.building, '壁'), cx, footY));
      }
    }
  }

  /**
   * 立て看板1つを作る（柱・置き物）。画面の外に出ているものは描かない。
   * @param {{ baked: { draw(ctx: CanvasRenderingContext2D): void }, art: { rows: string[], anchor: { x: number, y: number } } }} item 柱・置き物の絵
   * @param {number} x 足元の中央の街のドット x
   * @param {number} footY 足元の街のドット y
   * @returns {import('./depthOrder.js').Billboard} 立て看板
   */
  makeBillboard(item, x, footY) {
    const art = item.art;
    const left = x - art.anchor.x;
    const top = footY - art.anchor.y;
    const right = left + art.rows[0].length;
    return {
      footY,
      x,
      draw: (ctx, cam) => {
        if (right < cam.x || left > cam.x + VIEW.dotsW || footY < cam.y || top > cam.y + VIEW.dotsH) return;
        drawBakedAt(ctx, item.baked, x, footY, { cam });
      },
      drawZoomed: (ctx, frame, alpha) => this.drawBillboardZoomed(ctx, frame, alpha, item, x, footY, 0),
    };
  }

  /**
   * 扉の上の看板（店の名前の板）を、扉の柱とは別の立て看板として作る。
   * 決まり：看板は同じ足元（footY）の壁の柱より後に描く。看板は柱より左右にはみ出すので、
   * 並びの鍵の x を右隣の柱（x + マスの大きさ）より大きくして、隣の柱に塗りつぶされないようにする。
   * 看板の上端は扉の柱の上端にそろえ、中央（x）に重ねる。画面の外なら看板自身の範囲で判断して描かない。
   * @param {{ baked: { draw(ctx: CanvasRenderingContext2D): void }, art: { rows: string[], anchor: { x: number, y: number } } }} sign 看板の絵
   * @param {{ art: { rows: string[], anchor: { x: number, y: number } } }} door 扉の柱の絵（上端の位置を借りる）
   * @param {number} x 扉の柱の足元の中央の街のドット x
   * @param {number} footY 足元の街のドット y
   * @param {number} t マスの大きさ（ドット）
   * @returns {import('./depthOrder.js').Billboard} 立て看板
   */
  makeSignBillboard(sign, door, x, footY, t) {
    const art = sign.art;
    const doorTop = footY - door.art.anchor.y;
    const drawY = doorTop + art.anchor.y;
    const left = x - art.anchor.x;
    const right = left + art.rows[0].length;
    const top = drawY - art.anchor.y;
    return {
      footY,
      x: x + t + 1,
      draw: (ctx, cam) => {
        if (right < cam.x || left > cam.x + VIEW.dotsW || drawY < cam.y || top > cam.y + VIEW.dotsH) return;
        drawBakedAt(ctx, sign.baked, x, drawY, { cam });
      },
      drawZoomed: (ctx, frame, alpha) => this.drawBillboardZoomed(ctx, frame, alpha, sign, x, footY, drawY - footY),
    };
  }

  /**
   * 立て看板1つをズームの1コマで描く（立て看板はつぶさず、倍率 frame.scale で描く）。
   * 位置は billboardPlacement、画面の外かの判断は絵の広がり（anchor と rows）で screenBoxVisible。
   * alpha が 0 以下なら描かない。描く順はここでは決めない（ズームでは zoomView.js が決める）。
   * @param {CanvasRenderingContext2D} ctx 描く先
   * @param {import('./zoomProjection.js').ZoomFrame} frame 1コマのズームの値
   * @param {number} alpha 透明度（0〜1）
   * @param {{ baked: { draw(ctx: CanvasRenderingContext2D): void }, art: { rows: string[], anchor: { x: number, y: number } } }} item 絵
   * @param {number} x 描く基準の街のドット x
   * @param {number} footY 足元の街のドット y
   * @param {number} liftDots 描く基準の足元からのずれ（ドット。看板は drawY − footY）
   * @returns {void}
   */
  drawBillboardZoomed(ctx, frame, alpha, item, x, footY, liftDots) {
    if (alpha <= 0) return;
    const art = item.art;
    const placement = billboardPlacement(frame, x, footY, liftDots);
    const box = {
      left: -art.anchor.x,
      top: -art.anchor.y,
      right: art.rows[0].length - art.anchor.x,
      bottom: art.rows.length - art.anchor.y,
    };
    if (!screenBoxVisible(placement, box)) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    drawBakedScaled(ctx, item.baked, placement.x, placement.y, { scaleX: frame.scale });
    ctx.restore();
  }

  /**
   * 画面に入るマスの範囲（列・行の最小と最大）を求める。
   * @param {{ x: number, y: number }} cam カメラの位置
   * @returns {{ c0: number, c1: number, r0: number, r1: number }} 範囲（地図の中に収める）
   */
  visibleRange(cam) {
    const t = this.tileDots;
    return {
      c0: Math.max(0, Math.floor(cam.x / t)),
      c1: Math.min(this.map.cols - 1, Math.floor((cam.x + VIEW.dotsW - 1) / t)),
      r0: Math.max(0, Math.floor(cam.y / t)),
      r1: Math.min(this.map.rows - 1, Math.floor((cam.y + VIEW.dotsH - 1) / t)),
    };
  }

  /**
   * 絵のマスの表のうち画面に入るマスを描く。
   * @param {CanvasRenderingContext2D} ctx 描く先
   * @param {(object|null)[][]} cells floorCells か roofCells
   * @param {{ x: number, y: number }} cam カメラの位置
   * @returns {void}
   */
  drawCells(ctx, cells, cam) {
    const { c0, c1, r0, r1 } = this.visibleRange(cam);
    const t = this.tileDots;
    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) {
        const cell = cells[row][col];
        if (cell !== null) drawBakedAt(ctx, cell.baked, col * t, row * t, { cam });
      }
    }
  }

  /**
   * 地面の床（道路・歩道・芝生）を描く。画面に入るマスだけ。
   * @param {CanvasRenderingContext2D} ctx 描く先
   * @param {{ x: number, y: number }} cam カメラの位置（整数ドット）
   * @returns {void}
   */
  drawFloor(ctx, cam) {
    this.drawCells(ctx, this.floorCells, cam);
  }

  /**
   * 地面の屋根を描く。立て看板の後に呼ぶ（建物の裏の帯に入った人を隠すため）。画面に入るマスだけ。
   * @param {CanvasRenderingContext2D} ctx 描く先
   * @param {{ x: number, y: number }} cam カメラの位置（整数ドット）
   * @returns {void}
   */
  drawRoofs(ctx, cam) {
    this.drawCells(ctx, this.roofCells, cam);
  }

  /**
   * 絵のマスの表のうち画面に映るマスを、ズームの1コマで描く（地面なので縦につぶれる）。
   * 各マスは groundRectToScreen の四角に合わせて拡大する。
   * @param {CanvasRenderingContext2D} ctx 描く先
   * @param {(object|null)[][]} cells floorCells か roofCells
   * @param {import('./zoomProjection.js').ZoomFrame} frame 1コマのズームの値
   * @returns {void}
   */
  drawCellsZoomed(ctx, cells, frame) {
    const t = this.tileDots;
    const { c0, c1, r0, r1 } = visibleTileRange(frame, { cols: this.map.cols, rows: this.map.rows, tileDots: t });
    for (let row = r0; row <= r1; row++) {
      for (let col = c0; col <= c1; col++) {
        const cell = cells[row][col];
        if (cell === null) continue;
        const rect = groundRectToScreen(frame, col * t, row * t, t, t);
        drawBakedScaled(ctx, cell.baked, rect.x, rect.y, { scaleX: rect.w / t, scaleY: rect.h / t });
      }
    }
  }

  /**
   * 地面の床をズームの1コマで描く。描く順（床 → 立て看板 → 屋根）はズームでは zoomView.js が決める。
   * @param {CanvasRenderingContext2D} ctx 描く先
   * @param {import('./zoomProjection.js').ZoomFrame} frame 1コマのズームの値
   * @returns {void}
   */
  drawFloorZoomed(ctx, frame) {
    this.drawCellsZoomed(ctx, this.floorCells, frame);
  }

  /**
   * 地面の屋根をズームの1コマで、透明度 alpha で描く（0 以下なら描かない）。立て看板の後に呼ぶのは zoomView.js。
   * 屋根のマスの下には床の絵が無いので、屋根が薄いあいだは下地（ズームの背景）が見える。
   * @param {CanvasRenderingContext2D} ctx 描く先
   * @param {import('./zoomProjection.js').ZoomFrame} frame 1コマのズームの値
   * @param {number} alpha 透明度（0〜1）
   * @returns {void}
   */
  drawRoofsZoomed(ctx, frame, alpha) {
    if (alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    this.drawCellsZoomed(ctx, this.roofCells, frame);
    ctx.restore();
  }

  /**
   * すべての焼き付けを手放す。
   * @returns {void}
   */
  dispose() {
    for (const table of [this.tiles, this.walls, this.doors, this.signs, this.props]) {
      for (const key of Object.keys(table)) table[key].baked.dispose();
    }
  }
}
