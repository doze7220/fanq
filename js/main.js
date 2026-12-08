/**
 * 責務: ゲームの入口。URL の読み取り（開発モードと開発用の戦闘の起動の判定）と、最初のシーンを選んでの Engine.start の呼び出しだけを行う。
 */
import { Engine } from 'oz';
import { TownScene } from './scenes/townScene.js';
import { DevBattleScene } from './scenes/devBattleScene.js';
import { SCREEN } from './tuning.js';
import { LAYERS } from './names.js';

/** URL の検索部分（URL の読み取りはここだけ）。 */
const params = new URLSearchParams(location.search);

/** 開発モードかどうか（URL に debug が付いているとき真）。 */
const debug = params.has('debug');

/** 開発用の戦闘の相手を選ぶ値（URL の battle の値。`?battle` だけなら空文字、付いていなければ null。解釈はしない）。 */
const battleParam = params.get('battle');

/** 開発用の戦闘から始めるかどうか（URL に battle が付いているとき真）。 */
const devBattle = battleParam !== null;

Engine.start({
  canvas: document.querySelector('canvas'),
  width: SCREEN.width,
  height: SCREEN.height,
  layers: [LAYERS.main],
  scene: devBattle ? new DevBattleScene({ initial: battleParam }) : new TownScene(),
  debug,
});
