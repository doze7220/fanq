/**
 * 責務: キーの割り当て（キーコードからゲームの操作への対応）の置き場。キーコードはここだけに書く。
 * 何も import しない。
 */

/**
 * 歩く向きごとのキー（KeyboardEvent.code）。配列なので後で別のキーを足せる。
 * @type {{ up: string[], down: string[], left: string[], right: string[] }}
 */
export const MOVE_KEYS = Object.freeze({
  /** 上へ歩くキー。 */
  up: Object.freeze(['ArrowUp']),
  /** 下へ歩くキー。 */
  down: Object.freeze(['ArrowDown']),
  /** 左へ歩くキー。 */
  left: Object.freeze(['ArrowLeft']),
  /** 右へ歩くキー。 */
  right: Object.freeze(['ArrowRight']),
});

/**
 * 戦闘の操作ごとのキー（KeyboardEvent.code）。配列なので後で別のキーを足せる。
 * 鍵 z・x・c は js/tuning.js の DEV_MASH.perSec の鍵と同じ。
 * @type {{ z: string[], x: string[], c: string[], guard: string[] }}
 */
export const BATTLE_KEYS = Object.freeze({
  /** Z のキー。戦闘では殴る（押した瞬間の回数を数える）。街ではコインを見せる・受ける。 */
  z: Object.freeze(['KeyZ']),
  /** X のキー。戦闘では開発モードのオート連打だけ。街ではコインを見せる・受ける。 */
  x: Object.freeze(['KeyX']),
  /** C のキー。戦闘では開発モードのオート連打だけ。街ではコインを見せる・受ける。 */
  c: Object.freeze(['KeyC']),
  /** ガードのキー。押している間ガードする。 */
  guard: Object.freeze(['KeyV']),
});

/**
 * 開発モード・開発用の起動方法のときだけ使うキー（KeyboardEvent.code）。
 * @type {{ poseGallery: string, battleRetry: string }}
 */
export const DEBUG_KEYS = Object.freeze({
  /** 人の絵の一覧の出し入れ。 */
  poseGallery: 'KeyP',
  /** 開発用の起動方法の戦闘で、決着の後に新しい相手と戦い直す。 */
  battleRetry: 'Enter',
});

/**
 * 歩く向きのキーの押下から、歩く向きを求める。
 * @param {function(string): boolean} isDown キーコードを受け取り、押されていれば真を返す関数
 * @returns {{ x: number, y: number }} 歩く向き（右−左、下−上。各 -1・0・1）
 */
export function moveInput(isDown) {
  const any = (codes) => codes.some((code) => isDown(code));
  return {
    x: (any(MOVE_KEYS.right) ? 1 : 0) - (any(MOVE_KEYS.left) ? 1 : 0),
    y: (any(MOVE_KEYS.down) ? 1 : 0) - (any(MOVE_KEYS.up) ? 1 : 0),
  };
}

/**
 * 戦闘のキーの押下から、各操作のキーを押しているかを求める。押しているかだけを返し、
 * 同時押しの優先（Z と V ならガード）は js/rules/fighter.js が決める（ここでは決めない）。
 * @param {function(string): boolean} isDown キーコードを受け取り、押されていれば真を返す関数
 * @returns {{ z: boolean, x: boolean, c: boolean, guard: boolean }} 各操作のキーを押しているか
 */
export function battleKeysHeld(isDown) {
  const any = (codes) => codes.some((code) => isDown(code));
  return {
    z: any(BATTLE_KEYS.z),
    x: any(BATTLE_KEYS.x),
    c: any(BATTLE_KEYS.c),
    guard: any(BATTLE_KEYS.guard),
  };
}

/**
 * 押した瞬間を数えるキー（z・x・c）の名前を求める。
 * @param {string} code KeyboardEvent.code
 * @returns {?('z'|'x'|'c')} BATTLE_KEYS の z・x・c のどれかのキーならその名前、ほかは null
 */
export function battleMashKey(code) {
  for (const key of ['z', 'x', 'c']) {
    if (BATTLE_KEYS[key].includes(code)) return key;
  }
  return null;
}

/**
 * 街のコインの操作のキー。戦闘と同じキー（BATTLE_KEYS から作る）。
 * present は見せる・受ける、refuse は断る。
 * @type {{ present: string[], refuse: string[] }}
 */
export const COIN_KEYS = Object.freeze({
  /** コインを見せる・受けるキー（Z・X・C）。 */
  present: Object.freeze([...BATTLE_KEYS.z, ...BATTLE_KEYS.x, ...BATTLE_KEYS.c]),
  /** コインを断るキー（V）。 */
  refuse: BATTLE_KEYS.guard,
});

/**
 * 街でランキング画面を開け閉めするキー。DEBUG_KEYS.battleRetry とは別の項目
 * （同じ Enter だが、使う場面（街／開発用の戦闘）が重ならない）。
 * @type {{ toggle: string[] }}
 */
export const RANKING_KEYS = Object.freeze({
  /** ランキング画面を開く・閉じるキー（Enter）。 */
  toggle: Object.freeze(['Enter']),
});

/**
 * 街で食べる・寝るのキー（Z）。入口で食べる・寝るができないときはコインを見せる・受ける
 * （どちらにするかは js/rules/town.js の playerAct が決める）。
 * COIN_KEYS.present と同じキーを含むので、シーンは先にこちらを見る。
 * @type {{ act: string[] }}
 */
export const LIVING_KEYS = Object.freeze({
  /** 食べる・寝るのキー（Z。BATTLE_KEYS から作る）。 */
  act: BATTLE_KEYS.z,
});
