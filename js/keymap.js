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
 * 戦闘のパンチのキー（KeyboardEvent.code）。配列なので後で別のキーを足せる。
 * 歩くのは MOVE_KEYS の左右（moveInput の x）。鍵は js/rules/fighter.js の PUNCH_KINDS の値と同じ。
 * @type {{ jab: string[], straight: string[] }}
 */
export const BATTLE_KEYS = Object.freeze({
  /** ジャブのキー（Z）。 */
  jab: Object.freeze(['KeyZ']),
  /** ストレートのキー（X）。 */
  straight: Object.freeze(['KeyX']),
});

/**
 * 開発モード・開発用の起動方法のときだけ使うキー（KeyboardEvent.code）。
 * @type {{ poseGallery: string, battleRetry: string }}
 */
export const DEBUG_KEYS = Object.freeze({
  /** 人の絵の一覧の出し入れ。 */
  poseGallery: 'KeyP',
  /** 開発用の起動方法の戦闘で、決着の後に同じ相手ともう一度戦う。 */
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
 * 押した瞬間にパンチになるキーの、パンチの種類を求める。
 * @param {string} code KeyboardEvent.code
 * @returns {?('jab'|'straight')} BATTLE_KEYS の jab・straight のどちらかのキーならその名前、ほかは null
 */
export function battlePunchKey(code) {
  for (const kind of ['jab', 'straight']) {
    if (BATTLE_KEYS[kind].includes(code)) return kind;
  }
  return null;
}

/**
 * 街のコインの操作のキー。戦闘のキーとは別に自前の値で持つ。
 * present は見せる・受ける、refuse は断る。
 * @type {{ present: string[], refuse: string[] }}
 */
export const COIN_KEYS = Object.freeze({
  /** コインを見せる・受けるキー（Z・X・C）。 */
  present: Object.freeze(['KeyZ', 'KeyX', 'KeyC']),
  /** コインを断るキー（V）。 */
  refuse: Object.freeze(['KeyV']),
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
  /** 食べる・寝るのキー（Z）。 */
  act: Object.freeze(['KeyZ']),
});
