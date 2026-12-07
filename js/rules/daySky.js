/**
 * 責務: 時刻から空の見え方の割合（空の色が移る2つの時間帯と移り具合・太陽と月の弧の上の進み・星の出方）を求める。
 * 時間帯と区切りは clock.js の口で読み、ここで区切りの時刻を数え直さない。描画（js/view/skyView.js）は返した割合から色と位置を決めるだけ。
 */
import { SKY } from '../tuning.js';
import {
  PERIODS,
  periodOf,
  hoursToMs,
  nearestPeriodBoundary,
  msSincePeriodStart,
  msBetweenPeriodStarts,
} from './clock.js';

/**
 * 太陽が出る時間帯。この時間帯の始まりに太陽が弧の左端から出る（太陽は SUN_SET_PERIOD の始まりまで）。
 * 太陽・月の出入りを変えるときだけ見直す（時間帯を足すときの書き足す所は clock.js の先頭）。
 * @type {string}
 */
export const SUN_RISE_PERIOD = PERIODS.morning;

/**
 * 太陽が沈み、月が出る時間帯。この時間帯の始まりに月が弧の左端から出る（月は SUN_RISE_PERIOD の始まりまで）。
 * 太陽・月の出入りを変えるときだけ見直す。
 * @type {string}
 */
export const SUN_SET_PERIOD = PERIODS.night;

/**
 * 星が出る時間帯。夜へ移る間に少しずつ出て、朝へ移る間に少しずつ消える。
 * 星の出る時間帯を変えるときだけ見直す。
 * @type {string}
 */
export const STAR_PERIOD = PERIODS.night;

/**
 * 空の見え方の割合。
 * @typedef {Object} SkyReading
 * @property {string} from 空の色が移る前の時間帯（PERIODS の値）
 * @property {string} to 空の色が移った後の時間帯（PERIODS の値。移っていないときは from と同じ）
 * @property {number} mix to の色の割合（0〜1）
 * @property {number} stars 星の出方（0〜1）
 * @property {?number} sunArc 太陽の弧の上の進み（0 以上 1 未満。出ていないときは null）
 * @property {?number} moonArc 月の弧の上の進み（0 以上 1 未満。出ていないときは null）
 */

/**
 * 空の色の移り（どの2つの時間帯の間を、どれだけ移っているか）を返す。
 * 時間帯の区切りの前後それぞれ SKY.blendHours の間だけ移る。区切りちょうどで mix は 0.5、
 * 区切りの blendHours 前で 0（前の時間帯だけ）、blendHours 後で 1（次の時間帯だけ）。移っていないときは from と to が同じで mix 0。
 * いちばん近い区切りだけを見る（2 × SKY.blendHours が最も短い時間帯の長さより短いことに頼る）。日をまたぐ夜でも
 * nearestPeriodBoundary が折り返すので同じに求まる。
 * @param {{ ms: number }} clock 時刻
 * @returns {{ from: string, to: string, mix: number }} from・to は PERIODS の値、mix は 0〜1（to の割合）
 */
export function skyBlend(clock) {
  const boundary = nearestPeriodBoundary(clock);
  const span = hoursToMs(SKY.blendHours);
  if (Math.abs(boundary.offsetMs) < span) {
    return {
      from: boundary.before,
      to: boundary.after,
      mix: (boundary.offsetMs + span) / (2 * span),
    };
  }
  const period = periodOf(clock);
  return { from: period, to: period, mix: 0 };
}

/**
 * 空の色の移りの中での、ある時間帯の色の割合を返す。
 * @param {{ from: string, to: string, mix: number }} blend skyBlend の結果
 * @param {string} period PERIODS の値
 * @returns {number} 0〜1（from がその時間帯なら 1 − mix、to がその時間帯なら mix。両方なら足す）
 */
export function periodWeight(blend, period) {
  return (blend.from === period ? 1 - blend.mix : 0) + (blend.to === period ? blend.mix : 0);
}

/**
 * 星の出方を返す。夜の真ん中で 1、昼の真ん中で 0。夜へ移る間・朝へ移る間は空の色の移りと同じ割合。
 * @param {{ from: string, to: string, mix: number }} blend skyBlend の結果
 * @returns {number} 0〜1
 */
export function starAmount(blend) {
  return periodWeight(blend, STAR_PERIOD);
}

/**
 * 太陽と月の弧の上の進みを返す。太陽は SUN_RISE_PERIOD の始まりから SUN_SET_PERIOD の始まりまで、
 * 月は SUN_SET_PERIOD の始まりから SUN_RISE_PERIOD の始まりまで（日をまたぐ）。どちらか一方だけが 0 以上 1 未満の数で、もう一方は null。
 * 弧の左端が 0、右端が 1。
 * @param {{ ms: number }} clock 時刻
 * @returns {{ sunArc: ?number, moonArc: ?number }} 進み（0 以上 1 未満）か null
 */
export function celestialArcs(clock) {
  const day = msBetweenPeriodStarts(SUN_RISE_PERIOD, SUN_SET_PERIOD);
  const sinceRise = msSincePeriodStart(clock, SUN_RISE_PERIOD);
  if (sinceRise < day) return { sunArc: sinceRise / day, moonArc: null };
  const night = msBetweenPeriodStarts(SUN_SET_PERIOD, SUN_RISE_PERIOD);
  return { sunArc: null, moonArc: msSincePeriodStart(clock, SUN_SET_PERIOD) / night };
}

/**
 * 空の見え方の割合をまとめて返す。シーンは描くたびにこれを呼び、結果を SkyPainter.draw に渡す。
 * @param {{ ms: number }} clock 時刻
 * @returns {SkyReading} skyBlend・starAmount・celestialArcs をまとめたもの
 */
export function skyReading(clock) {
  const blend = skyBlend(clock);
  const arcs = celestialArcs(clock);
  return {
    from: blend.from,
    to: blend.to,
    mix: blend.mix,
    stars: starAmount(blend),
    sunArc: arcs.sunArc,
    moonArc: arcs.moonArc,
  };
}
