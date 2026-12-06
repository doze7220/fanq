/**
 * 責務: 開発用の起動方法の戦闘。相手の NPC のステータスと戦い方をその場で乱数から作って戦闘のシーンを始め、
 * 決着の後の再戦のキーで新しい相手の戦闘に替える。戦績（js/rules/battleRecord.js）の参照を持ち、決着を足して次の試合に渡し、描く。
 */
import { Engine } from 'oz';
import { DEBUG_KEYS } from '../keymap.js';
import { LAYERS } from '../names.js';
import { createRng, randomSeed } from '../rules/rng.js';
import { playerStats, rollNpcStats } from '../rules/fighterStats.js';
import { rollNpcStyle } from '../rules/npcFighting.js';
import { createBattleRecord, addBattleResult, battleRecordSummary } from '../rules/battleRecord.js';
import { PERSON_LOOKS } from '../view/personLooks.js';
import { drawRetryHint } from '../view/battleHud.js';
import { drawBattleRecord } from '../view/battleRecordView.js';
import { BattleScene } from './battleScene.js';

/** 開発用の戦闘のシーン。プレイヤーと、乱数で作った NPC 1人の戦いで、決着の後に再戦できる。 */
export class DevBattleScene extends BattleScene {
  /**
   * 相手の NPC のステータス・戦い方・見た目を乱数から作って戦闘のシーンを始める（`Engine` は使わない）。
   * 見た目の番号は NPC の色の組（1 〜 PERSON_LOOKS.length - 1。組 0 はプレイヤー専用）から選ぶ。
   * 決着したティックに結果を戦績へ足す（戦績の数を変えるのは addBattleResult だけ）。
   * @param {import('../rules/battleRecord.js').BattleRecord} [record] 戦績の参照。省略は 0 から数える新しい戦績
   */
  constructor(record = createBattleRecord()) {
    const rng = createRng(randomSeed());
    super({
      fighters: [{ stats: playerStats() }, { stats: rollNpcStats(rng) }],
      looks: [0, 1 + rng.int(PERSON_LOOKS.length - 1)],
      npcStyle: rollNpcStyle(rng),
      seed: randomSeed(),
      onResult: (outcome) => addBattleResult(record, outcome.winner),
    });
    /** @type {import('../rules/battleRecord.js').BattleRecord} 戦績（再戦の次のシーンに同じ参照を渡す） */
    this.record = record;
  }

  /**
   * 決着の後に再戦のキーが押されたら、同じ戦績を渡して新しい相手の戦闘に替える。
   * 始めに親の onKeyDown を呼ぶ（呼ばないと戦闘中の Z・X の押した瞬間がパンチにならない）。
   * @param {string} code KeyboardEvent.code
   * @returns {void}
   */
  onKeyDown(code) {
    super.onKeyDown(code);
    if (this.battle.result !== null && code === DEBUG_KEYS.battleRetry) Engine.changeScene(new DevBattleScene(this.record));
  }

  /**
   * 戦闘を描き、戦績を左下に重ね、決着していれば再戦の案内も重ねる。状態は変えない。
   * @param {CanvasRenderingContext2D} ctx 論理座標で描ける描画コンテキスト
   * @param {string} layer 描画対象のレイヤー名
   * @param {{ realDelta: number, gameTime: number, timeScale: number }} time エンジンの描画の時間（読み取り専用。ここでは使わない）
   * @returns {void}
   */
  draw(ctx, layer, time) {
    super.draw(ctx, layer, time);
    if (layer !== LAYERS.main) return;
    drawBattleRecord(ctx, battleRecordSummary(this.record));
    if (this.battle.result !== null) drawRetryHint(ctx, DEBUG_KEYS.battleRetry);
  }
}
