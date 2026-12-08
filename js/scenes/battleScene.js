/**
 * 責務: 戦闘のシーン。ルールの戦闘の状態を描き、キー入力（左右の歩き・Z・X の押した瞬間のパンチ）と NPC の戦い方をそのティックの入力にしてルールを進め、ティックの経過時間と決着をそれぞれの受け取り先に渡す。
 * 状態はルールの状態への参照・描画の部品・まだティックに渡していないパンチだけで、HP・勝敗・位置をここで計算しない。
 */
import { Engine, Scene } from 'oz';
import { LAYERS } from '../names.js';
import { moveInput, battlePunchKey } from '../keymap.js';
import { createBattle, stepBattle, battleOutcome } from '../rules/battle.js';
import { forwardFromScreen, PUNCH_KINDS } from '../rules/fighter.js';
import { createNpcBrain, npcBattleInput } from '../rules/npcFighting.js';
import { createRng } from '../rules/rng.js';
import { drawBattleBackdrop } from '../view/battleBackdrop.js';
import { FighterPainter } from '../view/fighterView.js';
import { drawBattleHud } from '../view/battleHud.js';

/** 戦闘のシーン。プレイヤーと NPC の1対1を描き、1ティックずつ進める。 */
export class BattleScene extends Scene {
  /**
   * 戦闘に要る材料を覚える（`Engine` は使わない。Engine.start の前に作られうるため）。
   * @param {object} setup 戦闘の材料
   * @param {import('../rules/battle.js').FighterSetup[]} setup.fighters 二人の始まりの状態（0 がプレイヤー、1 が NPC）
   * @param {import('../rules/battleStage.js').BattleStage} [setup.stage] 戦闘の舞台（街から入ったときは beginPlayerFight が返したもの）。渡さないとき（開発用の起動方法）は createBattle の既定 standardStage()
   * @param {number[]} setup.looks 二人の見た目の番号（fighters と同じ順）
   * @param {import('../view/nameplateView.js').Nameplate[]} setup.nameplates 二人の順位と名前（fighters と同じ順。順位は戦闘を始めたときの値で、戦闘の間は変わらない）
   * @param {import('../rules/npcFighting.js').NpcStyle} setup.npcStyle NPC の戦い方
   * @param {number} setup.seed NPC の戦い方の乱数の種
   * @param {function(import('../rules/battle.js').BattleOutcome): void} [setup.onResult] 結果の受け取り先。決着したティックに1回呼ぶ（update の中なので、受け取り先でシーンの操作をしてよい）。街から入ったときは街のシーンが渡す
   * @param {function(number): void} [setup.onTick] ティックの経過時間の受け取り先。stepBattle を呼ぶティックごとに、その前に1回 dt を渡す（決着したティックも含む。決着した後のティックでは呼ばない）。街から入ったときは街のシーンが渡す（街の時刻を進める）。渡さないとき（開発用の起動方法）は何もしない
   * @param {function(CanvasRenderingContext2D): void} [setup.drawBackdrop] 背景の描き方。街から入ったときは街のシーンがズームのつなぎの描き方（街並みの背景）を渡す。渡さないときは単色の空と床（drawBattleBackdrop）。開発用の起動方法は DevBattleScene が決まった時刻の空を描く背景を渡す
   * @param {?function(CanvasRenderingContext2D): void} [setup.drawOverlay] 二人の後・表示の前に重ねる描き方（時間帯の色合いなど）。渡さないときは重ねるものは無し
   */
  constructor({ fighters, stage, looks, nameplates, npcStyle, seed, onResult = () => {}, onTick = () => {}, drawBackdrop = drawBattleBackdrop, drawOverlay = null }) {
    super();
    this.fighterSetups = fighters;
    this.stage = stage;
    this.looks = looks;
    this.nameplates = nameplates;
    this.npcStyle = npcStyle;
    this.seed = seed;
    this.onResult = onResult;
    this.onTick = onTick;
    this.drawBackdrop = drawBackdrop;
    this.drawOverlay = drawOverlay;
  }

  /**
   * 戦闘の状態・NPC の戦い方・描画の部品・まだティックに渡していないパンチを作る（焼き付けは Engine.start の後のここで作る）。
   * @returns {void}
   */
  init() {
    this.battle = createBattle({ fighters: this.fighterSetups, stage: this.stage });
    this.npcBrain = createNpcBrain(this.npcStyle, createRng(this.seed));
    this.fighterPainter = new FighterPainter(this.looks);
    /** まだティックに渡していないパンチの種類（PUNCH_KINDS の値）。なければ null。 */
    this.pendingPunch = null;
  }

  /**
   * Z・X を押した瞬間に、パンチを pendingPunch に入れる。onKeyDown は押した瞬間に1回ずつ届き、
   * キーリピートでは呼ばれないので、押しっぱなしでは続けて出ない。次の update が回るまで持ち越すので、
   * update が0回のフレームに押した分も取りこぼさない。決まり：ジャブが来たら 'jab'（すでにストレートでも上書き）、
   * ストレートが来たら pendingPunch が null のときだけ 'straight'（同じフレームに Z と X が両方来たらジャブ）。
   * @param {string} code KeyboardEvent.code
   * @returns {void}
   */
  onKeyDown(code) {
    const kind = battlePunchKey(code);
    if (kind === PUNCH_KINDS.jab) this.pendingPunch = PUNCH_KINDS.jab;
    else if (kind === PUNCH_KINDS.straight && this.pendingPunch === null) this.pendingPunch = PUNCH_KINDS.straight;
  }

  /**
   * プレイヤーのキーと NPC の戦い方をそのティックの入力にして、戦闘を1ティック進める。決着したティックに結果を渡す。
   * 歩きは左右キーの押している状態を forwardFromScreen で前後にし、パンチは takePunch が渡す
   * （1フレームに複数のティックが回るときは最初のティックに渡す）。パンチを出せるかはルールが決める。
   * NPC の頭には、自分・相手・舞台（this.battle.stage）・dt を渡す（描画なしの戦闘と同じ形。判断はシーンでは持たない）。
   * 決着済みでなければ、戦闘を進める前に onTick(dt) を1回呼ぶ（決着したティックも含み、決着した後のティックでは呼ばない）。
   * @param {number} dt 経過時間（ミリ秒）
   * @returns {void}
   */
  update(dt) {
    if (this.battle.result !== null) return;
    this.onTick(dt);
    const [player, npc] = this.battle.fighters;
    const screenX = moveInput((code) => Engine.isKeyDown(code)).x;
    const inputs = [
      { move: forwardFromScreen(player, screenX), punch: this.takePunch() },
      npcBattleInput(this.npcBrain, npc, player, this.battle.stage, dt),
    ];
    if (stepBattle(this.battle, inputs, dt)) this.onResult(battleOutcome(this.battle));
  }

  /**
   * まだティックに渡していないパンチを取り出し、pendingPunch を null に戻す。
   * 最初に回るティックに渡し、2つ目以降のティックは null になる（update が回らなかったフレームの分は、
   * 次に回る最初のティックまで持ち越す）。
   * @returns {?string} パンチの種類（PUNCH_KINDS の値）か null
   */
  takePunch() {
    const punch = this.pendingPunch;
    this.pendingPunch = null;
    return punch;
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
    this.fighterPainter.drawFighter(ctx, this.battle.fighters[0], { look: this.looks[0], nowMs });
    this.fighterPainter.drawFighter(ctx, this.battle.fighters[1], { look: this.looks[1], nowMs });
    if (this.drawOverlay !== null) this.drawOverlay(ctx);
    drawBattleHud(ctx, this.battle, this.nameplates);
  }

  /**
   * 描画の部品の焼き付けを手放す。
   * @returns {void}
   */
  destroy() {
    this.fighterPainter.dispose();
  }
}
