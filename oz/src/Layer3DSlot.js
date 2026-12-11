/**
 * @fileoverview 責務: 3D の層の登録の置き場（登録の受け付け、締め切りと受け取り）。
 * Three.js と oz/three/ を import せず、他のエンジンモジュールも import しない。
 */

/**
 * 3D の部分（oz/three/）が登録する口。
 * @typedef {object} Layer3DHook
 * @property {function(): (HTMLCanvasElement|null)} getCanvas
 *   渡された 3D の canvas を返す（未指定なら null）。Engine.start が1回読む。
 * @property {function(number, number): void} start
 *   Engine.start が、検証の後・Screen を作る前に1回呼ぶ（引数は論理解像度の幅・高さ）。
 *   描画器・カメラを作る。WebGL が使えなければ例外を投げる。
 * @property {function(number): void} tick
 *   GameLoop が固定ティックのループの中で、各ティックの Scenes.update の前に呼ぶ。引数は1ティックの長さ（ミリ秒。timeScale の影響を受けない）。
 *   3D の層の動き（カメラ・不透明度）を進める。
 * @property {function(object): void} render
 *   GameLoop が毎フレーム、更新の後・2D の描画の前に呼ぶ。引数は 2D の draw に渡すのと同じ time。
 */

/**
 * 登録された口。未登録なら null。
 * @type {Layer3DHook|null}
 */
let hook = null;

/**
 * 登録を締め切ったか（lockLayer3D が呼ばれたか）。
 * @type {boolean}
 */
let locked = false;

/**
 * 3D の層の口を登録する。oz/three の Layer3D.js が読み込まれたときに、その最上位から呼ぶ。
 * 投げたときは状態を変えない。
 * @param {Layer3DHook} newHook getCanvas・start・tick・render を持つオブジェクト
 * @returns {void}
 * @throws {Error} 口の関数が足りないとき、すでに登録されているとき、締め切った後のとき
 */
export function registerLayer3D(newHook) {
  if (
    newHook === null ||
    typeof newHook !== 'object' ||
    typeof newHook.getCanvas !== 'function' ||
    typeof newHook.start !== 'function' ||
    typeof newHook.tick !== 'function' ||
    typeof newHook.render !== 'function'
  ) {
    throw new Error('[oz] registerLayer3D: hook (getCanvas・start・tick・render を持つオブジェクト) が渡されていません');
  }
  if (locked) {
    throw new Error('[oz] registerLayer3D: Engine.start の後には登録できません（oz/three は静的な import で、Engine.start より前に読み込んでください）');
  }
  if (hook !== null) {
    throw new Error('[oz] registerLayer3D: 3D の層はすでに登録されています（oz/three が別の URL で2回読み込まれていないか確かめてください）');
  }
  hook = newHook;
}

/**
 * 登録を締め切り、登録された口を返す。Engine.start だけが呼ぶ。
 * 何度呼んでも同じものを返す（Engine.start の途中の失敗の後の呼び直しのため）。
 * @returns {Layer3DHook|null} 登録された口（無ければ null）
 */
export function lockLayer3D() {
  locked = true;
  return hook;
}
