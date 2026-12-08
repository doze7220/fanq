/**
 * 責務: プレイヤーがいない間の暗転。画面を暗くし、真っ暗の間に渡された早回しを1回呼び、一言を見せてから明けるシーンと、その口を持つ。
 * プレイヤーがいない間の暗転（暗いまま渡された後の早回し・一言・明ける見せ方を含む）はこのファイルが持つ。
 */
import { Engine, Scene } from 'oz';
import { SCREEN, TRANSITION, AWAY_VIEW } from '../tuning.js';
import { LAYERS } from '../names.js';
import { AWAY_REASONS, awayHours } from '../rules/living.js';

/**
 * 暗転で画面全体を塗る色。
 * @type {string}
 */
const BLACK_COLOR = '#000';

/**
 * 真っ暗の間に見せる一言の文字の色。
 * @type {string}
 */
const MESSAGE_COLOR = '#fff';

/**
 * いなくなった理由ごとの、真っ暗の間に見せる一言。鍵は living.js の AWAY_REASONS の値。
 * どの一言も living.js の awayHours（LIVING.eatHours・sleepHours・knockoutHours）から作る（数値を変えても一言がずれないように、数値を直書きしない）。
 * @type {Readonly<Record<string, string>>}
 */
export const AWAY_MESSAGES = Object.freeze(
  Object.fromEntries(Object.values(AWAY_REASONS).map((reason) => [reason, `${awayHours(reason)}時間後……`])),
);

/**
 * 0〜1 に収める。
 * @param {number} v 値
 * @returns {number} 0〜1 に収めた値
 */
function clamp01(v) {
  return Math.min(1, Math.max(0, v));
}

/**
 * プレイヤーがいない間の暗転のシーン。暗くする → 真っ暗で早回しを1回呼び一言を見せる → 明ける → 自分を外す。
 * 見せ方の状態は経過時間（elapsedMs）・暗くなりきったか（reachedDark）・早回しを呼んだか（didDark）だけ（ほかは作るときに渡す設定値）。
 * 口1（startDark が偽）は、ふつうは真っ暗＋一言が描かれてから早回しするが、1フレームに複数ティック回るときは一言が描かれる前に早回しすることがある（口2は積まれたフレームで必ず先に描かれる）。
 * シーンの操作（popScene）は update の中だけで呼び、draw・init・destroy では呼ばない。キーは受けない。
 */
class AwayBlackoutScene extends Scene {
  /**
   * 暗転のシーンを作る。
   * @param {object} options 設定
   * @param {boolean} options.startDark 真なら真っ暗から始める（暗くする側を見せない）
   * @param {string} options.message 真っ暗の間に見せる一言
   * @param {function(): void} options.onDark 真っ暗になった次の update で1回だけ呼ぶ（早回しなど重い計算はここで行う。口1は、ふつうは真っ暗＋一言が描かれた後だが、1フレームに複数ティック回るときは描かれる前のことがある。口2は必ず描かれた後）
   */
  constructor({ startDark, message, onDark }) {
    super();
    this.startDark = startDark;
    this.message = message;
    this.onDark = onDark;
    this.elapsedMs = 0;
    this.reachedDark = false;
    this.didDark = false;
  }

  /**
   * 暗くし終えるまでの時間（ミリ秒）。真っ暗から始めるなら 0。
   * @returns {number} 暗くする時間
   */
  fadeOutMs() {
    return this.startDark ? 0 : TRANSITION.fadeOutMs;
  }

  /**
   * 時間を進める。順は「真っ暗になった update では早回しを呼ばない → 次の update で onDark を1回呼ぶ（早回し）→ 保持 → 明ける」。明け終わったら自分を外す。
   * 早回しの間は画面が止まって見えるので、間に描画をはさんで一言を先に出しておくためである。口2（startDark）は FadeScene が積んだフレームで必ず先に描かれる。
   * 口1は、ふつうは真っ暗＋一言が描かれてから早回しするが、1フレームに複数ティック回るとき（シーンの操作が起きないティックの後に同じフレームの次のティックが続くとき）は、一言が描かれる前に早回しすることがある。
   * 保持・明ける時間は暗くなりきった時点（口1は elapsedMs が fadeOutMs に達した時点、口2は始まり）から数える（早回しの前の1〜2ティック分と、早回しにかかった時間（1フレームで進む上限まで）だけ、早回しの後の保持が短くなる）。
   * @param {number} dt 経過時間（ミリ秒）
   * @returns {void}
   */
  update(dt) {
    this.elapsedMs += dt;
    if (!this.didDark) {
      if (this.elapsedMs >= this.fadeOutMs()) {
        if (!this.reachedDark) {
          this.reachedDark = true;
          return;
        }
        this.didDark = true;
        this.onDark();
      }
      return;
    }
    if (this.elapsedMs >= this.fadeOutMs() + AWAY_VIEW.holdMs + TRANSITION.fadeInMs) Engine.popScene();
  }

  /**
   * 暗さ（0〜1）。暗くする間は増え、真っ暗の間は 1、明ける間は減る。
   * @returns {number} 暗さ
   */
  darkness() {
    const fadeOut = this.fadeOutMs();
    if (!this.didDark) return fadeOut === 0 ? 1 : clamp01(this.elapsedMs / fadeOut);
    const fadeInStart = fadeOut + AWAY_VIEW.holdMs;
    return 1 - clamp01((this.elapsedMs - fadeInStart) / TRANSITION.fadeInMs);
  }

  /**
   * 画面全体を暗さに応じた黒で塗り、真っ暗の間は中央に一言を描く。状態は変えない。
   * @param {CanvasRenderingContext2D} ctx 論理座標で描ける描画コンテキスト
   * @param {string} layer 描画対象のレイヤー名
   * @returns {void}
   */
  draw(ctx, layer) {
    if (layer !== LAYERS.main) return;
    const darkness = this.darkness();
    ctx.globalAlpha = darkness;
    ctx.fillStyle = BLACK_COLOR;
    ctx.fillRect(0, 0, SCREEN.width, SCREEN.height);
    if (darkness < 1) return;
    ctx.globalAlpha = 1;
    ctx.fillStyle = MESSAGE_COLOR;
    ctx.font = `${AWAY_VIEW.textSize}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(this.message, SCREEN.width / 2, SCREEN.height / 2);
  }
}

/**
 * 口1「街から」：暗くして、真っ暗の間に onDark（早回し）を1回呼び、一言を見せて明ける。
 * 呼んでよい場所：最前面のシーン（街）の update・onKeyDown の中。
 * スタックの動き：`[街]` → `[街, 暗転]` → `[街]`。
 * @param {object} options 設定
 * @param {string} options.message 真っ暗の間に見せる一言（AWAY_MESSAGES の値）
 * @param {function(): void} options.onDark 真っ暗になった次の update で1回呼ぶ（ふつうは真っ暗＋一言が描かれた後だが、1フレームに複数ティック回るときは一言が描かれる前のことがある）
 * @returns {void}
 */
export function blackoutWhileAway({ message, onDark }) {
  Engine.pushScene(new AwayBlackoutScene({ startDark: false, message, onDark }));
}

/**
 * 口2「暗いまま渡す」：真っ暗から始まる暗転のシーンを作って返す（積まない）。
 * fadeTransition.js の `fadeToTown` に渡す（戦闘から街へのつなぎで、暗いまま早回し・一言・明けるを見せる）。
 * 積まれるときのスタックの動き：`[街, 戦闘, 暗く]` → `[街, この暗転]` → `[街]`。
 * @param {object} options 設定
 * @param {string} options.message 真っ暗の間に見せる一言（AWAY_MESSAGES の値）
 * @param {function(): void} options.onDark 真っ暗＋一言が描かれた後の update で1回呼ぶ
 * @returns {Scene} 真っ暗から始まる暗転のシーン
 */
export function darkAwayScene({ message, onDark }) {
  return new AwayBlackoutScene({ startDark: true, message, onDark });
}
