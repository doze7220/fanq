/**
 * @fileoverview 責務: requestAnimationFrame による1フレームの処理順序（入力の配信、3D の層の動き、更新、3D の層の描画、2D の描画、デバッグ表示）の制御。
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
  /** @type {{tick: function(number): void, render: function(object): void}|null} 3D の層の動きと描画の口。3D の層が登録されていないときは null */
  #layer3d;

  /**
   * @param {object} deps 依存するモジュール
   * @param {CanvasRenderingContext2D} deps.ctx 描画コンテキスト
   * @param {object} deps.time Time インスタンス
   * @param {object} deps.scenes Scenes インスタンス
   * @param {object} deps.layers Layers インスタンス
   * @param {object} deps.input Input インスタンス
   * @param {object} deps.overlay DebugOverlay インスタンス（常に渡される。表示の有無は DebugOverlay が持つ）
   * @param {{tick: function(number): void, render: function(object): void}|null} [deps.layer3d=null] 3D の層の口（tick(tickLength)・render(time) を持つ）。省略・null なら 3D の層の動きも描画も呼ばない
   */
  constructor({ ctx, time, scenes, layers, input, overlay, layer3d = null }) {
    this.#ctx = ctx;
    this.#time = time;
    this.#scenes = scenes;
    this.#layers = layers;
    this.#input = input;
    this.#overlay = overlay;
    this.#layer3d = layer3d;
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
   * 3. 蓄積がティック長に達している間（Time.consumeTick が真の間）、3D の層の tick(tickLength)（3D の層が登録されているときだけ）と
   *    Scenes.update(tickLength) をこの順に繰り返す（固定ティック）。3D の層を先に進めるのは、update の中で読む 3D の状態が、
   *    そのティックの分まで進んだもの（このあと描かれる絵と同じカメラ）になるため。
   * 4. 3D の層の render（3D の層が登録されているときだけ。time.view を渡す）
   * 5. Layers.render（2D の描画）
   * 6. DebugOverlay.update と draw（FPS の計算と表示）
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
      if (this.#layer3d !== null) {
        this.#layer3d.tick(time.tickLength);
      }
      scenes.update(time.tickLength);
      if (scenes.consumeChanged()) {
        time.discardAccumulated();
        break;
      }
    }
    if (this.#layer3d !== null) {
      this.#layer3d.render(time.view);
    }
    this.#layers.render(this.#ctx, scenes, time.view);
    this.#overlay.update(time.view.realDelta);
    this.#overlay.draw(this.#ctx);
    requestAnimationFrame((next) => this.#frame(next));
  }
}
