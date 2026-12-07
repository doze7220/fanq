/**
 * 責務: 描画なしの街の早回し：ふだんの1ティック（town.js の stepTown）を CLOCK.fastForwardStepMs の刻みでくり返す。
 * 要約した計算は使わない（NPC の予定・回復・いない人が戻る・コインのやり取りもふだんどおり進む）。
 */
import { CLOCK } from '../tuning.js';
import { stepTown } from './town.js';
import { msUntilReturn } from './living.js';

/**
 * 早回しの間プレイヤーを歩かせない入力（凍結）。
 * @type {Readonly<{ x: number, y: number }>}
 */
const STILL = Object.freeze({ x: 0, y: 0 });

/**
 * 残り時間 ms を刻みで進めるのに必要な回数の上限（止まらない不具合で画面が固まらないための守り）。
 * @param {number} ms 進めたい時間（ミリ秒。負のときは 0 として数える）
 * @returns {number} Math.ceil(ms / 刻み) + 2
 */
function stepLimitFor(ms) {
  return Math.ceil(Math.max(ms, 0) / CLOCK.fastForwardStepMs) + 2;
}

/**
 * 刻みでくり返す、このファイルで唯一のループ。
 * 1回ごとに leftOf() で残り時間を求め、null ならやめる。そうでなければ stepTown(town, STILL, min(刻み, max(残り, 0))) を1回呼ぶ。
 * 最後の刻みは残り時間まで短くなるので、時刻はちょうどの時刻に着く。残りが 0 以下でも1回は stepTown が走る（戻る処理のため）。
 * 回数が maxSteps に達したらやめる（止まらない不具合の守り）。
 * stepTown には view を渡さない（画面が無いものとして呼ぶ）ので、始まる NPC 同士のファイトはすべてその場で決着し、進行中の画面の中のファイトは続きが進む。
 * @param {import('./town.js').Town} town 街の状態（書き換える）
 * @param {function(): (number|null)} leftOf 呼ぶたびに今の残り時間（ミリ秒）を返す。くり返しをやめるときは null を返す
 * @param {number} maxSteps stepTown を呼ぶ回数の上限
 * @returns {number} 進めた時間（town.clock.ms の差。ミリ秒）
 */
function repeatSteps(town, leftOf, maxSteps) {
  const startMs = town.clock.ms;
  for (let i = 0; i < maxSteps; i += 1) {
    const left = leftOf();
    if (left === null) break;
    stepTown(town, STILL, Math.min(CLOCK.fastForwardStepMs, Math.max(left, 0)));
  }
  return town.clock.ms - startMs;
}

/**
 * 街の時刻を durationMs だけ、ふだんの stepTown で進める（プレイヤーは歩かない）。最後の刻みを短くして、ちょうどその分だけ進む。
 * 回数の上限は Math.ceil(durationMs / 刻み) + 2。呼ぶ場面は、描画なしで時間を飛ばしたいとき（今のところテストと計測）。
 * @param {import('./town.js').Town} town 街の状態（書き換える）
 * @param {number} durationMs 進める時間（ミリ秒）
 * @returns {number} 進めた時間（ミリ秒）
 */
export function fastForwardTown(town, durationMs) {
  const end = town.clock.ms + durationMs;
  return repeatSteps(town, () => {
    const left = end - town.clock.ms;
    return left > 0 ? left : null;
  }, stepLimitFor(durationMs));
}

/**
 * プレイヤーがいない間、戻る時刻まで stepTown で進める。残り時間は living.js の msUntilReturn から求める（away.returnAt を引き算しない）。
 * 最後の刻みは戻る時刻ちょうどに着き（食べる・寝る・暗転の戻る時刻ちょうど。長さは LIVING.eatHours・sleepHours・knockoutHours）、そのティックで returnDuePeople が戻す。
 * 残りが 0 以下でも1回 stepTown が走る。回数の上限は Math.ceil(残り / 刻み) + 2。プレイヤーがいなければ何もしない。
 * 呼ぶ場面：プレイヤーがいない間の暗転の真っ暗の間に、街のシーンから1回の update の中でまとめて呼ぶ。
 * @param {import('./town.js').Town} town 街の状態（書き換える）
 * @returns {number} 進めた時間（ミリ秒）
 */
export function fastForwardWhileAway(town) {
  const first = msUntilReturn(town, town.player);
  return repeatSteps(town, () => msUntilReturn(town, town.player), stepLimitFor(first ?? 0));
}
