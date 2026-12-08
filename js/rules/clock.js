/**
 * 責務: ゲーム内の時刻（0日目の 0:00 からの経過）の状態と進め方、時刻の読み（日・時・分）、時間帯と時間帯の区切りの判定。
 * 時刻と時間帯はここだけで求める（シーン・描画・NPC の予定・暮らしで数え直さない）。
 */
import { CLOCK } from '../tuning.js';

/*
 * 【時間帯を足すときの書き足す所】
 *  - js/rules/clock.js の PERIODS・PERIOD_ORDER
 *  - js/tuning.js の CLOCK.periodStartHours・DAY_TINT・SKY.colors
 *  - js/view/townHud.js の PERIOD_LABELS
 *  - js/rules/daySky.js の SUN_RISE_PERIOD・SUN_SET_PERIOD・STAR_PERIOD（太陽・月の出入りや星の出る時間帯を変えるときだけ）
 * PERIOD_ORDER は朝を先頭、日をまたぐ夜を最後にする（periodOf・periodStamp・nearestPeriodBoundary がこの並びに頼る）。
 * ダイナー・モーテル・NPC の予定（living.js・npcRoutine.js）は時間帯の値を見ない
 * （食事は periodStamp で時間帯ごとに1回と数えるだけ）。
 */

/**
 * 時間帯の値。CLOCK.periodStartHours・DAY_TINT の鍵と同じ。
 * @type {{ morning: 'morning', noon: 'noon', night: 'night' }}
 */
export const PERIODS = Object.freeze({
  morning: 'morning',
  noon: 'noon',
  night: 'night',
});

/**
 * 一日の中での時間帯の並び。朝を先頭、日をまたぐ夜を最後にする（periodOf・periodStamp・nearestPeriodBoundary が頼る）。
 * @type {readonly string[]}
 */
const PERIOD_ORDER = Object.freeze([PERIODS.morning, PERIODS.noon, PERIODS.night]);

/**
 * ゲーム内の1時間の長さ（実時間のミリ秒）。ゲーム内の時刻を1時間進めるは ms に HOUR_MS を足すこと。
 * @type {number}
 */
export const HOUR_MS = CLOCK.dayMs / 24;

/**
 * ゲーム内の時刻。
 * @typedef {Object} Clock
 * @property {number} ms 0日目の 0:00 からの経過（ミリ秒）
 */

/**
 * 時刻を作る。
 * @param {number} [startHour] 始まりの時（0〜23）。省略すると CLOCK.startHour
 * @returns {Clock} 0日目の startHour 時ちょうどの時刻
 */
export function createClock(startHour = CLOCK.startHour) {
  return { ms: startHour * HOUR_MS };
}

/**
 * 時刻を進める。呼ぶのは town.js の stepTown の先頭と advanceTownClockInFight（プレイヤーの戦闘の間）だけ。
 * @param {Clock} clock 時刻（書き換える）
 * @param {number} dt 経過時間（ミリ秒）
 * @returns {void}
 */
export function advanceClock(clock, dt) {
  clock.ms += dt;
}

/**
 * ゲーム内の時間（時間）を ms に直す。
 * @param {number} hours ゲーム内の時間（時間）
 * @returns {number} ミリ秒
 */
export function hoursToMs(hours) {
  return hours * HOUR_MS;
}

/**
 * 一日の中の経過（ミリ秒）を返す。
 * @param {Clock} clock 時刻
 * @returns {number} 0 以上 CLOCK.dayMs 未満
 */
function msOfDayOf(clock) {
  return clock.ms - Math.floor(clock.ms / CLOCK.dayMs) * CLOCK.dayMs;
}

/**
 * その時刻が何日目かを返す（0日目の 0:00 から数えて0始まり。0:00 ちょうどは新しい日）。日付はここだけで求める（ほかで CLOCK.dayMs で割って数え直さない）。
 * 日付が変わったかは、この値が違うかで見る（たとえば、覚えておいた値と今の値を比べる）。
 * @param {Clock} clock 時刻
 * @returns {number} 日（0始まりの整数）
 */
export function dayOf(clock) {
  return Math.floor(clock.ms / CLOCK.dayMs);
}

/**
 * 時刻の読み（日・時・分）を返す。丸め（10分刻みなど）は表示の側で行う。
 * @param {Clock} clock 時刻
 * @returns {{ day: number, hour: number, minute: number }} 日（0始まり）・時（0〜23）・分（0〜59）
 */
export function clockReading(clock) {
  const day = dayOf(clock);
  const msOfDay = clock.ms - day * CLOCK.dayMs;
  const hour = Math.floor(msOfDay / HOUR_MS);
  const minute = Math.floor((msOfDay - hour * HOUR_MS) / (HOUR_MS / 60));
  return { day, hour, minute };
}

/**
 * 時刻の時間帯を返す。CLOCK.periodStartHours のちょうどの時刻は新しい時間帯。夜は night の始まりから翌日の morning の始まりまで（日をまたぐ）。
 * @param {Clock} clock 時刻
 * @returns {string} PERIODS の値
 */
export function periodOf(clock) {
  const msOfDay = msOfDayOf(clock);
  const starts = CLOCK.periodStartHours;
  if (msOfDay >= starts.night * HOUR_MS || msOfDay < starts.morning * HOUR_MS) return PERIODS.night;
  let result = PERIODS.morning;
  for (const period of PERIOD_ORDER) {
    if (period === PERIODS.night) continue;
    if (starts[period] * HOUR_MS <= msOfDay) result = period;
  }
  return result;
}

/**
 * ある時間帯の始まりの、一日の中の経過（ミリ秒）。
 * @param {string} period PERIODS の値
 * @returns {number} CLOCK.periodStartHours[period] × HOUR_MS
 */
function periodStartMs(period) {
  return CLOCK.periodStartHours[period] * HOUR_MS;
}

/**
 * 値を 0 以上 CLOCK.dayMs 未満に折り返す（日をまたぐ差の計算用）。
 * @param {number} ms ミリ秒
 * @returns {number} 0 以上 CLOCK.dayMs 未満
 */
function wrapDay(ms) {
  return ((ms % CLOCK.dayMs) + CLOCK.dayMs) % CLOCK.dayMs;
}

/**
 * いまの時刻にいちばん近い時間帯の区切り（ある時間帯 after の始まり）を返す。区切りの判定はここだけで行う（描画・シーンで数え直さない）。
 * 区切りからのずれは (−CLOCK.dayMs / 2, CLOCK.dayMs / 2] に折り返して比べる（日をまたぐ区切りも近い方を選ぶ）。
 * 同じ近さのときは、ずれが正（過ぎた区切り）の方を選ぶ。before は PERIOD_ORDER で after の1つ前（先頭なら最後）。
 * PERIOD_ORDER が一日の中の時刻の順（朝が先頭、日をまたぐ夜が最後）であることに頼る。
 * @param {Clock} clock 時刻
 * @returns {{ before: string, after: string, offsetMs: number }} before・after は PERIODS の値。offsetMs は区切りからのずれ（区切りより前は負、ちょうどは 0、後は正。絶対値は CLOCK.dayMs / 2 以下）
 */
export function nearestPeriodBoundary(clock) {
  const msOfDay = msOfDayOf(clock);
  const half = CLOCK.dayMs / 2;
  let bestIndex = 0;
  let bestOffset = Infinity;
  for (let i = 0; i < PERIOD_ORDER.length; i++) {
    let offset = wrapDay(msOfDay - periodStartMs(PERIOD_ORDER[i]));
    if (offset > half) offset -= CLOCK.dayMs;
    const better =
      Math.abs(offset) < Math.abs(bestOffset) ||
      (Math.abs(offset) === Math.abs(bestOffset) && offset > bestOffset);
    if (better) {
      bestIndex = i;
      bestOffset = offset;
    }
  }
  const n = PERIOD_ORDER.length;
  return {
    before: PERIOD_ORDER[(bestIndex + n - 1) % n],
    after: PERIOD_ORDER[bestIndex],
    offsetMs: bestOffset,
  };
}

/**
 * いまから見て、その時間帯の直近の始まりからの経過を返す（日をまたぐ）。
 * @param {Clock} clock 時刻
 * @param {string} period PERIODS の値
 * @returns {number} ミリ秒。0 以上 CLOCK.dayMs 未満（始まりちょうどは 0）
 */
export function msSincePeriodStart(clock, period) {
  return wrapDay(msOfDayOf(clock) - periodStartMs(period));
}

/**
 * 時間帯 from の始まりから、次に来る時間帯 to の始まりまでの長さを返す（日をまたぐ）。
 * @param {string} from PERIODS の値
 * @param {string} to PERIODS の値
 * @returns {number} ミリ秒。0 より大きく CLOCK.dayMs 以下（同じ時間帯なら CLOCK.dayMs）
 */
export function msBetweenPeriodStarts(from, to) {
  const d = wrapDay(periodStartMs(to) - periodStartMs(from));
  return d === 0 ? CLOCK.dayMs : d;
}

/**
 * 時間帯1回ごとに違う番号を返す。夜（night の始まりから翌日の morning の始まりまで）を1つとして数える。
 * 一日の区切りを朝の始まりにずらして数えるので、日をまたぐ夜が1つの番号になる。
 * PERIOD_ORDER の先頭が朝であることに頼る。
 * @param {Clock} clock 時刻
 * @returns {number} 整数
 */
export function periodStamp(clock) {
  const shifted = clock.ms - CLOCK.periodStartHours.morning * HOUR_MS;
  const logicalDay = Math.floor(shifted / CLOCK.dayMs);
  return logicalDay * PERIOD_ORDER.length + PERIOD_ORDER.indexOf(periodOf(clock));
}
