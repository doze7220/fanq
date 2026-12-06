/**
 * 責務: 開発用の起動方法の戦闘。相手の NPC のステータスと戦い方をその場で乱数から作って戦闘のシーンを始め、
 * 決着の後の再戦のキーで新しい相手の戦闘に替える。
 */
import { Engine } from 'oz';
import { DEBUG_KEYS } from '../keymap.js';
import { LAYERS } from '../names.js';
import { createRng, randomSeed } from '../rules/rng.js';
import { playerStats, rollNpcStats } from '../rules/fighterStats.js';
import { rollNpcStyle } from '../rules/npcFighting.js';
import { PERSON_LOOKS } from '../view/personLooks.js';
import { drawRetryHint } from '../view/battleHud.js';
import { BattleScene } from './battleScene.js';

/** 開発用の戦闘のシーン。プレイヤーと、乱数で作った NPC 1人の戦いで、決着の後に再戦できる。 */
export class DevBattleScene extends BattleScene {
  /**
   * 相手の NPC のステータス・戦い方・見た目を乱数から作って戦闘のシーンを始める（`Engine` は使わない）。
   * 見た目の番号は NPC の色の組（1 〜 PERSON_LOOKS.length - 1。組 0 はプレイヤー専用）から選ぶ。
   */
  constructor() {
    const rng = createRng(randomSeed());
    super({
      fighters: [{ stats: playerStats() }, { stats: rollNpcStats(rng) }],
      looks: [0, 1 + rng.int(PERSON_LOOKS.length - 1)],
      npcStyle: rollNpcStyle(rng),
      seed: randomSeed(),
    });
  }

  /**
   * 決着の後に再戦のキーが押されたら、新しい相手の戦闘に替える。
   * 始めに親の onKeyDown を呼ぶ（呼ばないと戦闘中の Z の押した瞬間が数えられない）。
   * @param {string} code KeyboardEvent.code
   * @returns {void}
   */
  onKeyDown(code) {
    super.onKeyDown(code);
    if (this.battle.result !== null && code === DEBUG_KEYS.battleRetry) Engine.changeScene(new DevBattleScene());
  }

  /**
   * 戦闘を描き、決着していれば再戦の案内を重ねる。状態は変えない。
   * @param {CanvasRenderingContext2D} ctx 論理座標で描ける描画コンテキスト
   * @param {string} layer 描画対象のレイヤー名
   * @param {{ realDelta: number, gameTime: number, timeScale: number }} time エンジンの描画の時間（読み取り専用。ここでは使わない）
   * @returns {void}
   */
  draw(ctx, layer, time) {
    super.draw(ctx, layer, time);
    if (layer === LAYERS.main && this.battle.result !== null) drawRetryHint(ctx, DEBUG_KEYS.battleRetry);
  }
}
