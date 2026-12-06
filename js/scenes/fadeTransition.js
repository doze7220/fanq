/**
 * 責務: 街と戦闘のつなぎ（暗転）。「街 → 戦闘」「戦闘 → 街」の2つの口と、画面をだんだん暗くし、真っ暗の間にシーンを入れ替えてだんだん明けるシーンを持つ。
 * つなぎの見せ方はこのファイルだけが持つ（後でズームに置き換えるときは、2つの口の中身を差し替える）。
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
 * 暗転のシーン。暗くする側と明ける側があり、見せ方の状態は暗さの進み具合（elapsedMs）だけ（ほかは作るときに渡す設定値）。
 * シーンの操作（popScene・pushScene）は update の中だけで呼び、draw・init・destroy では呼ばない。
 */
class FadeScene extends Scene {
  /**
   * 暗くする側（`{ holdMs, onDark }`）か、明ける側（`{ fadeIn: true }`）を作る。
   * @param {object} options 引数の形で側が決まる
   * @param {boolean} [options.fadeIn=false] 真なら明ける側（holdMs・onDark は使わない）
   * @param {number} [options.holdMs=0] 暗くする側：暗くし始めるまで、いまの画面をそのまま見せる時間（ミリ秒）
   * @param {function(): void} [options.onDark] 暗くする側：真っ暗になったときに1回呼ぶ（シーンの入れ替えをここで行う）
   */
  constructor({ fadeIn = false, holdMs = 0, onDark = () => {} } = {}) {
    super();
    this.fadeIn = fadeIn;
    this.holdMs = holdMs;
    this.onDark = onDark;
    this.elapsedMs = 0;
  }

  /**
   * 時間を進め、暗くする側は真っ暗になったらシーンを入れ替えて明ける側を積み、明ける側は明け終わったら自分を外す。
   * @param {number} dt 経過時間（ミリ秒）
   * @returns {void}
   */
  update(dt) {
    this.elapsedMs += dt;
    if (this.fadeIn) {
      if (this.elapsedMs >= TRANSITION.fadeInMs) Engine.popScene();
      return;
    }
    if (this.elapsedMs >= this.holdMs + TRANSITION.fadeOutMs) {
      Engine.popScene();
      this.onDark();
      Engine.pushScene(new FadeScene({ fadeIn: true }));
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
    const darkness = this.fadeIn
      ? 1 - clamp01(this.elapsedMs / TRANSITION.fadeInMs)
      : clamp01((this.elapsedMs - this.holdMs) / TRANSITION.fadeOutMs);
    ctx.globalAlpha = darkness;
    ctx.fillStyle = FADE_COLOR;
    ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
  }
}

/**
 * 口1「街 → 戦闘」：暗くして、真っ暗の間に戦闘のシーンを積み、明ける。
 * 呼んでよい場所：最前面のシーン（街）の update・onKeyDown の中。呼ぶときのスタックは `[街]`（街が最前面）。
 * スタックの動き：`[街, 暗く]` → `[街, 戦闘, 明ける]` → `[街, 戦闘]`。
 * @param {Scene} battleScene 積む戦闘のシーン（積むたびに新しいインスタンスを渡す）
 * @returns {void}
 */
export function transitionToBattle(battleScene) {
  Engine.pushScene(new FadeScene({ holdMs: 0, onDark: () => Engine.pushScene(battleScene) }));
}

/**
 * 口2「戦闘 → 街」：決着を見せる間をおいて暗くし、真っ暗の間に戦闘のシーンを外し、明ける。
 * 呼んでよい場所：最前面のシーン（戦闘）の update・onKeyDown の中（BattleScene の onResult の中）。呼ぶときのスタックは `[街, 戦闘]`（戦闘が最前面）。
 * スタックの動き：`[街, 戦闘, 暗く]` → `[街, 明ける]` → `[街]`。
 * @returns {void}
 */
export function transitionToTown() {
  Engine.pushScene(new FadeScene({ holdMs: TRANSITION.resultHoldMs, onDark: () => Engine.popScene() }));
}
