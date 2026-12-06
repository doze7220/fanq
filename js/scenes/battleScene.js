/**
 * 責務: 戦闘のシーン。ルールの戦闘の状態を描き、キー入力と NPC の戦い方を押しているキーにしてルールを進め、決着を結果の受け取り先に渡す。
 * 状態はルールの状態への参照と描画の部品だけで、HP・スタミナ・勝敗をここで計算しない。
 */
import { Engine, Scene } from 'oz';
import { BATTLE_VIEW } from '../tuning.js';
import { LAYERS } from '../names.js';
import { battleInput } from '../keymap.js';
import { createBattle, stepBattle, battleOutcome } from '../rules/battle.js';
import { createNpcBrain, npcBattleInput } from '../rules/npcFighting.js';
import { createRng } from '../rules/rng.js';
import { drawBattleBackdrop } from '../view/battleBackdrop.js';
import { FighterPainter } from '../view/fighterView.js';
import { drawBattleHud } from '../view/battleHud.js';

/** 戦闘のシーン。プレイヤー（左）と NPC（右）の1対1を描き、1ティックずつ進める。 */
export class BattleScene extends Scene {
  /**
   * 戦闘に要る材料を覚える（`Engine` は使わない。Engine.start の前に作られうるため）。
   * @param {object} setup 戦闘の材料
   * @param {import('../rules/battle.js').FighterSetup[]} setup.fighters 二人の始まりの状態（0 がプレイヤー、1 が NPC）
   * @param {number[]} setup.looks 二人の見た目の番号（fighters と同じ順）
   * @param {import('../rules/npcFighting.js').NpcStyle} setup.npcStyle NPC の戦い方
   * @param {number} setup.seed NPC の戦い方の乱数の種
   * @param {function(import('../rules/battle.js').BattleOutcome): void} [setup.onResult] 結果の受け取り先。決着したティックに1回呼ぶ（update の中なので、受け取り先でシーンの操作をしてよい）。街から入ったときは街のシーンが渡す
   * @param {function(CanvasRenderingContext2D): void} [setup.drawBackdrop] 背景の描き方。街から入ったときは街のシーンがズームのつなぎの描き方（街並みの背景）を渡す。渡さないとき（開発用の起動方法）は単色の背景（drawBattleBackdrop）
   * @param {?function(CanvasRenderingContext2D): void} [setup.drawOverlay] 二人の後・表示の前に重ねる描き方（時間帯の色合いなど）。渡さないときは重ねるものは無し
   */
  constructor({ fighters, looks, npcStyle, seed, onResult = () => {}, drawBackdrop = drawBattleBackdrop, drawOverlay = null }) {
    super();
    this.fighterSetups = fighters;
    this.looks = looks;
    this.npcStyle = npcStyle;
    this.seed = seed;
    this.onResult = onResult;
    this.drawBackdrop = drawBackdrop;
    this.drawOverlay = drawOverlay;
  }

  /**
   * 戦闘の状態・NPC の戦い方・描画の部品を作る（焼き付けは Engine.start の後のここで作る）。
   * @returns {void}
   */
  init() {
    this.battle = createBattle({ fighters: this.fighterSetups });
    this.npcBrain = createNpcBrain(this.npcStyle, createRng(this.seed));
    this.fighterPainter = new FighterPainter(this.looks);
  }

  /**
   * プレイヤーのキーと NPC の戦い方を押しているキーにして、戦闘を1ティック進める。決着したティックに結果を渡す。
   * @param {number} dt 経過時間（ミリ秒）
   * @returns {void}
   */
  update(dt) {
    if (this.battle.result !== null) return;
    const [player, npc] = this.battle.fighters;
    const inputs = [battleInput((code) => Engine.isKeyDown(code)), npcBattleInput(this.npcBrain, npc, player, dt)];
    if (stepBattle(this.battle, inputs, dt)) this.onResult(battleOutcome(this.battle));
  }

  /**
   * 主レイヤーに、背景（drawBackdrop）→ 二人 → 重ねるもの（drawOverlay。あれば）→ 表示の順で描く。状態は変えない。
   * @param {CanvasRenderingContext2D} ctx 論理座標で描ける描画コンテキスト
   * @param {string} layer 描画対象のレイヤー名
   * @returns {void}
   */
  draw(ctx, layer) {
    if (layer !== LAYERS.main) return;
    const nowMs = this.battle.elapsedMs;
    this.drawBackdrop(ctx);
    this.fighterPainter.drawFighter(ctx, this.battle.fighters[0], {
      look: this.looks[0],
      x: BATTLE_VIEW.playerX,
      facing: 'right',
      nowMs,
    });
    this.fighterPainter.drawFighter(ctx, this.battle.fighters[1], {
      look: this.looks[1],
      x: BATTLE_VIEW.npcX,
      facing: 'left',
      nowMs,
    });
    if (this.drawOverlay !== null) this.drawOverlay(ctx);
    drawBattleHud(ctx, this.battle);
  }

  /**
   * 描画の部品の焼き付けを手放す。
   * @returns {void}
   */
  destroy() {
    this.fighterPainter.dispose();
  }
}
