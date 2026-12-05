/**
 * 責務: ゲームの入口。開発モードの判定（URL の読み取り）と Engine.start の呼び出しだけを行う。
 */
import { Engine } from 'oz';
import { BootScene } from './scenes/bootScene.js';
import { SCREEN } from './tuning.js';
import { LAYERS } from './names.js';

/** 開発モードかどうか（URL に debug が付いているとき真）。 */
const debug = new URLSearchParams(location.search).has('debug');

Engine.start({
  canvas: document.querySelector('canvas'),
  width: SCREEN.width,
  height: SCREEN.height,
  layers: [LAYERS.main],
  scene: new BootScene(),
  debug,
});
