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
 * 開発モードのときだけ使うキー（KeyboardEvent.code）。
 * @type {{ poseGallery: string }}
 */
export const DEBUG_KEYS = Object.freeze({
  /** 人の絵の一覧の出し入れ。 */
  poseGallery: 'KeyP',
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
