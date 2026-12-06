/**
 * 責務: 戦闘のシーン。ルールの戦闘の状態を描き、キー入力（Z の押した瞬間の回数・V を押しているか・開発モードのオート連打）と NPC の戦い方をそのティックの入力にしてルールを進め、決着を結果の受け取り先に渡す。
 * 状態はルールの状態への参照・描画の部品・まだティックに渡していない押した回数だけで、HP・スタミナ・勝敗をここで計算しない。
 */
import { Engine, Scene } from 'oz';
import { BATTLE_VIEW, DEV_MASH } from '../tuning.js';
import { LAYERS } from '../names.js';
import { battleKeysHeld, battleMashKey } from '../keymap.js';
import { createBattle, stepBattle, battleOutcome } from '../rules/battle.js';
import { createAutoMash, stepAutoMashKeys } from '../rules/autoMash.js';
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
   * 戦闘の状態・NPC の戦い方・描画の部品・押した回数の持ち越しを作る（焼き付けは Engine.start の後のここで作る）。
   * 開発モード（Engine.debug。init の中なら読める）のときだけ、z・x・c ごとのオート連打を作る。
   * @returns {void}
   */
  init() {
    this.battle = createBattle({ fighters: this.fighterSetups });
    this.npcBrain = createNpcBrain(this.npcStyle, createRng(this.seed));
    this.fighterPainter = new FighterPainter(this.looks);
    /** まだティックに渡していない、押した瞬間の回数（鍵は BATTLE_KEYS の z・x・c）。 */
    this.pendingPresses = { z: 0, x: 0, c: 0 };
    /** 開発モードのオート連打（鍵ごと）。ふだんは null。 */
    this.autoMash = Engine.debug ? { z: createAutoMash(), x: createAutoMash(), c: createAutoMash() } : null;
  }

  /**
   * キーを押した瞬間に、その回数を数える（pendingPresses に足す）。onKeyDown は押した瞬間に1回ずつ届き、
   * キーリピートでは呼ばれないので、押しっぱなしは1回だけになる。次の update が回るまで持ち越すので、
   * update が0回のフレームに押した分も取りこぼさない。
   * @param {string} code KeyboardEvent.code
   * @returns {void}
   */
  onKeyDown(code) {
    const key = battleMashKey(code);
    if (key !== null) this.pendingPresses[key] += 1;
  }

  /**
   * プレイヤーのキーと NPC の戦い方をそのティックの入力にして、戦闘を1ティック進める。決着したティックに結果を渡す。
   * 押した瞬間の回数は takePresses が渡す（1フレームに複数のティックが回るときは最初のティックに全部渡す）。
   * @param {number} dt 経過時間（ミリ秒）
   * @returns {void}
   */
  update(dt) {
    if (this.battle.result !== null) return;
    const [player, npc] = this.battle.fighters;
    const held = battleKeysHeld((code) => Engine.isKeyDown(code));
    const inputs = [
      { presses: this.takePresses(held, dt), guard: held.guard },
      npcBattleInput(this.npcBrain, npc, player, dt),
    ];
    if (stepBattle(this.battle, inputs, dt)) this.onResult(battleOutcome(this.battle));
  }

  /**
   * このティックにプレイヤーが押した Z の回数を求め、持ち越している押した回数を 0 に戻す。
   * 押した瞬間の回数は最初に回るティックに全部渡す（2つ目以降のティックの分は 0。update が回らなかった
   * フレームの分は、次に回る最初のティックまで持ち越す）。
   * ふだんは Z の押した瞬間の回数だけ（X・C の押した瞬間は捨てる。Z の押しっぱなしもオート連打にしない）。
   * 開発モード（開発モードだけの数え方）は、z・x・c の押した瞬間の回数とオート連打の回数
   * （stepAutoMashKeys。同時に押しっぱなしにしても一番速いキー1つの速さ）のうち一番大きいものを使う
   * （押した瞬間の1回はオート連打の押し始めの1回と同じ押下なので、足すと二重に数えてしまう）。
   * 鍵ごとに足し合わせないので、同時押しや同じティックの複数キーでも回数は増えない。
   * stepAutoMashKeys は押した回数がなくても毎ティック3つとも進める（押しっぱなしの経過を正しく数えるため）。
   * @param {{ z: boolean, x: boolean, c: boolean, guard: boolean }} held 各キーを押しているか
   * @param {number} dt 経過時間（ミリ秒）
   * @returns {number} このティックに押した回数（0 以上の整数）
   */
  takePresses(held, dt) {
    let presses = 0;
    if (this.autoMash === null) {
      presses = this.pendingPresses.z;
    } else {
      const auto = stepAutoMashKeys(this.autoMash, held, DEV_MASH.perSec, dt);
      const pending = this.pendingPresses;
      presses = Math.max(pending.z, pending.x, pending.c, auto);
    }
    this.pendingPresses = { z: 0, x: 0, c: 0 };
    return presses;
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
