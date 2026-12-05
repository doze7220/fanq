/**
 * @fileoverview 責務: requestAnimationFrame による1フレームの処理順序（入力の配信、更新、描画、デバッグ表示）の制御。
 * 時間の計算、シーンの管理、描画の中身は持たず、引数で受け取ったモジュールを呼ぶだけとする。
 * 他のエンジンモジュールを import しない。
 */

/**
 * ゲームループ。1フレームの処理順序を固定して回す。
 */
export class GameLoop {
  /** @type {CanvasRenderingContext2D} */
  #ctx;
  /** @type {{beginFrame: function(number): void, consumeTick: function(): boolean, discardAccumulated: function(): void, tickLength: number, view: object}} */
  #time;
  /** @type {{update: function(number): void, consumeChanged: function(): boolean}} */
  #scenes;
  /** @type {{render: function(CanvasRenderingContext2D, object, object): void}} */
  #layers;
  /** @type {{dispatch: function(): void}} */
  #input;
  /** @type {{update: function(number): void, draw: function(CanvasRenderingContext2D): void}} 常に渡される DebugOverlay インスタンス */
  #overlay;

  /**
   * @param {object} deps 依存するモジュール
   * @param {CanvasRenderingContext2D} deps.ctx 描画コンテキスト
   * @param {object} deps.time Time インスタンス
   * @param {object} deps.scenes Scenes インスタンス
   * @param {object} deps.layers Layers インスタンス
   * @param {object} deps.input Input インスタンス
   * @param {object} deps.overlay DebugOverlay インスタンス（常に渡される。表示の有無は DebugOverlay が持つ）
   */
  constructor({ ctx, time, scenes, layers, input, overlay }) {
    this.#ctx = ctx;
    this.#time = time;
    this.#scenes = scenes;
    this.#layers = layers;
    this.#input = input;
    this.#overlay = overlay;
  }

  /**
   * ループを開始する。
   * @returns {void}
   */
  start() {
    requestAnimationFrame((now) => this.#frame(now));
  }

  /**
   * 1フレーム分の処理を行い、最後に次のフレームを予約する。
   * 途中で例外が起きた場合は予約されず、ループは止まる。
   * 呼ぶ順は次のとおりで、この順を変えてはならない。
   * 1. Time.beginFrame（時間を進め、蓄積する）
   * 2. Input.dispatch（溜めた入力の確定と配信）
   * 3. 蓄積がティック長に達している間（Time.consumeTick が真の間）、Scenes.update(tickLength) を繰り返す（固定ティック）
   * 4. Layers.render（描画）
   * 5. DebugOverlay.update と draw（FPS の計算と表示）
   * シーン操作（切り替え、積む、戻す）があったら（Scenes.consumeChanged が真なら）Time.discardAccumulated で蓄積を捨てる。
   * 確かめるのはフレームの始め・入力の配信の後・ティックごとの update の後の3か所で、ティックの途中で捨てたときはティックのループを抜ける。
   * @param {number} now requestAnimationFrame のコールバック引数の時刻（ミリ秒）
   * @returns {void}
   */
  #frame(now) {
    const time = this.#time;
    const scenes = this.#scenes;

    if (scenes.consumeChanged()) {
      time.discardAccumulated();
    }
    time.beginFrame(now);
    this.#input.dispatch();
    if (scenes.consumeChanged()) {
      time.discardAccumulated();
    }
    while (time.consumeTick()) {
      scenes.update(time.tickLength);
      if (scenes.consumeChanged()) {
        time.discardAccumulated();
        break;
      }
    }
    this.#layers.render(this.#ctx, scenes, time.view);
    this.#overlay.update(time.view.realDelta);
    this.#overlay.draw(this.#ctx);
    requestAnimationFrame((next) => this.#frame(next));
  }
}
