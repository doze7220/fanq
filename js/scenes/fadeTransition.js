/**
 * 責務: プレイヤーが暗転したときの、戦闘 → 街の暗転のつなぎ。決着を見せる間をおいて暗くし、明けずに暗いまま次のシーンへ渡す。
 * ズームのつなぎは zoomTransition.js、プレイヤーがいない間の暗転（明ける側を含む）は awayBlackout.js。
 */
import { Engine, Scene } from 'oz';
import { SCREEN, TRANSITION } from '../tuning.js';
import { LAYERS } from '../names.js';

/**
 * 暗転で画面全体を塗る色。
 * @type {string}
 */
const FADE_COLOR = '#000';

/**
 * 0〜1 に収める。
 * @param {number} v 値
 * @returns {number} 0〜1 に収めた値
 */
function clamp01(v) {
  return Math.min(1, Math.max(0, v));
}

/**
 * 暗くするシーン。見せ方の状態は暗さの進み具合（elapsedMs）だけ（ほかは作るときに渡す設定値）。
 * シーンの操作（popScene・pushScene）は update の中だけで呼び、draw・init・destroy では呼ばない。
 */
class FadeScene extends Scene {
  /**
   * 暗くするシーンを作る。
   * @param {object} options 設定値
   * @param {number} options.holdMs 暗くし始めるまで、いまの画面をそのまま見せる時間（ミリ秒）
   * @param {function(): void} options.onDark 真っ暗になったときに1回呼ぶ（戦闘を外す）
   * @param {Scene} options.nextScene 真っ暗の後に積むシーン（暗いまま渡す先）
   */
  constructor({ holdMs, onDark, nextScene }) {
    super();
    this.holdMs = holdMs;
    this.onDark = onDark;
    this.nextScene = nextScene;
    this.elapsedMs = 0;
  }

  /**
   * 時間を進め、真っ暗になったら自分を外し、onDark を呼び、nextScene を積む。
   * @param {number} dt 経過時間（ミリ秒）
   * @returns {void}
   */
  update(dt) {
    this.elapsedMs += dt;
    if (this.elapsedMs >= this.holdMs + TRANSITION.fadeOutMs) {
      Engine.popScene();
      this.onDark();
      Engine.pushScene(this.nextScene);
    }
  }

  /**
   * 画面全体を暗さに応じた透明度で塗る。状態は変えない。
   * @param {CanvasRenderingContext2D} ctx 論理座標で描ける描画コンテキスト
   * @param {string} layer 描画対象のレイヤー名
   * @returns {void}
   */
  draw(ctx, layer) {
    if (layer !== LAYERS.main) return;
    ctx.globalAlpha = clamp01((this.elapsedMs - this.holdMs) / TRANSITION.fadeOutMs);
    ctx.fillStyle = FADE_COLOR;
    ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
  }
}

/**
 * 口「戦闘 → 街」：決着を見せる間をおいて暗くし、真っ暗の間に戦闘のシーンを外し、明けずに darkScene を積む（明けるのは darkScene の役目）。
 * 呼んでよい場所：最前面のシーン（戦闘）の update・onKeyDown の中（BattleScene の onResult の中）。呼ぶときのスタックは `[街, 戦闘]`（戦闘が最前面）。
 * スタックの動き：`[街, 戦闘, 暗く]` → `[街, darkScene]`。
 * @param {Scene} darkScene 真っ暗の間に戦闘を外した後に積むシーン（暗いまま次のシーンへ渡す）
 * @returns {void}
 */
export function fadeToTown(darkScene) {
  Engine.pushScene(
    new FadeScene({ holdMs: TRANSITION.resultHoldMs, onDark: () => Engine.popScene(), nextScene: darkScene }),
  );
}
