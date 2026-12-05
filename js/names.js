/**
 * 責務: 名前の値（アセット名・レイヤー名）の置き場。
 * 名前の値はここだけに書く。何も import しない。
 */

/**
 * レイヤー名。Engine.start の layers と、シーンの draw の layer 判定に使う。
 * @type {{ main: string }}
 */
export const LAYERS = Object.freeze({
  /** 主な描画を行うレイヤー。 */
  main: 'main',
});
