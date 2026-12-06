/** 責務: 時刻のルール（js/rules/clock.js）の時刻の読み・時間帯・番号・次の朝を確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { CLOCK } from '../js/tuning.js';
import {
  PERIODS,
  HOUR_MS,
  createClock,
  advanceClock,
  hoursToMs,
  clockReading,
  periodOf,
  periodStamp,
  nextMorningMs,
} from '../js/rules/clock.js';

/** 時間帯の始まりの時（区切りを変えても期待する時間帯が保たれるよう、時刻はここから作る）。 */
const S = CLOCK.periodStartHours;

/**
 * 指定の日・時・分の時刻を作る。
 * @param {number} day 日
 * @param {number} hour 時
 * @param {number} [minute] 分
 * @returns {{ ms: number }} 時刻
 */
function at(day, hour, minute = 0) {
  return { ms: day * CLOCK.dayMs + hour * HOUR_MS + minute * (HOUR_MS / 60) };
}

test('一日の長さと始まりの時刻', () => {
  assert.equal(CLOCK.dayMs, 10 * 60 * 1000);
  assert.equal(HOUR_MS * 24, CLOCK.dayMs);
  assert.equal(hoursToMs(2), 2 * HOUR_MS);
  const c = createClock();
  assert.deepEqual(clockReading(c), { day: 0, hour: CLOCK.startHour, minute: 0 });
  assert.equal(periodOf(c), PERIODS.morning);
});

test('経過時間から時刻を読む', () => {
  const c = createClock(0);
  advanceClock(c, 7.5 * HOUR_MS);
  assert.deepEqual(clockReading(c), { day: 0, hour: 7, minute: 30 });
  advanceClock(c, CLOCK.dayMs);
  assert.deepEqual(clockReading(c), { day: 1, hour: 7, minute: 30 });
});

test('時間帯の区切りの境目', () => {
  const justBefore = (h) => at(0, h - 1, 59);
  assert.equal(periodOf(justBefore(S.noon)), PERIODS.morning);
  assert.equal(periodOf(at(0, S.noon)), PERIODS.noon);
  assert.equal(periodOf(justBefore(S.evening)), PERIODS.noon);
  assert.equal(periodOf(at(0, S.evening)), PERIODS.evening);
  assert.equal(periodOf(at(0, S.night)), PERIODS.night);
  assert.equal(periodOf(at(0, 23, 59)), PERIODS.night);
  assert.equal(periodOf(at(0, 0)), PERIODS.night);
  assert.equal(periodOf(justBefore(S.morning)), PERIODS.night);
  assert.equal(periodOf(at(0, S.morning)), PERIODS.morning);
});

test('夜が日をまたいでも periodStamp は1つ', () => {
  assert.equal(periodStamp(at(0, 21)), periodStamp(at(1, 2)));
  assert.notEqual(periodStamp(at(1, 2)), periodStamp(at(1, 6)));
  assert.notEqual(periodStamp(at(0, S.noon)), periodStamp(at(0, S.evening)));
  assert.notEqual(periodStamp(at(1, S.noon)), periodStamp(at(0, S.noon)));
});

test('nextMorningMs は次の朝の始まり', () => {
  assert.equal(nextMorningMs(at(0, 21)), at(1, S.morning).ms);
  assert.equal(nextMorningMs(at(1, 2)), at(1, S.morning).ms);
});
