/** 責務: 時刻のルール（js/rules/clock.js）の時刻の読み・時間帯・番号・区切り（いちばん近い区切り・始まりからの経過・始まりの間の長さ）を確かめる。 */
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
  dayOf,
  periodOf,
  periodStamp,
  nearestPeriodBoundary,
  msSincePeriodStart,
  msBetweenPeriodStarts,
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
  assert.equal(CLOCK.dayMs, 6 * 60 * 1000);
  assert.equal(HOUR_MS, 15 * 1000);
  assert.equal(HOUR_MS * 24, CLOCK.dayMs);
  assert.deepEqual(Object.values(PERIODS), ['morning', 'noon', 'night']);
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

test('dayOf: 0日目から数えた日。0:00 ちょうどで新しい日・clockReading の day と同じ', () => {
  const c = createClock(0);
  assert.equal(dayOf(c), 0);
  advanceClock(c, CLOCK.dayMs - 1);
  assert.equal(dayOf(c), 0);
  advanceClock(c, 1);
  assert.equal(dayOf(c), 1);
  assert.equal(dayOf({ ms: CLOCK.dayMs * 3 + HOUR_MS }), 3);
  for (const ms of [0, 1, HOUR_MS * 7.5, CLOCK.dayMs - 1, CLOCK.dayMs, CLOCK.dayMs * 2 + HOUR_MS * 13]) {
    assert.equal(dayOf({ ms }), clockReading({ ms }).day);
  }
});

test('時間帯の区切りの境目', () => {
  const justBefore = (h) => at(0, h - 1, 59);
  assert.equal(periodOf(justBefore(S.noon)), PERIODS.morning);
  assert.equal(periodOf(at(0, S.noon)), PERIODS.noon);
  assert.equal(periodOf(justBefore(S.night)), PERIODS.noon);
  assert.equal(periodOf(at(0, S.night)), PERIODS.night);
  assert.equal(periodOf(at(0, 23, 59)), PERIODS.night);
  assert.equal(periodOf(at(0, 0)), PERIODS.night);
  assert.equal(periodOf(justBefore(S.morning)), PERIODS.night);
  assert.equal(periodOf(at(0, S.morning)), PERIODS.morning);
});

test('6分で1日が巡る（朝 → 昼 → 夜 → 翌日の朝、境目は 5時・13時・21時ちょうど）', () => {
  const c = createClock(5);
  const periodMs = CLOCK.dayMs / 3;
  assert.equal(periodMs, 120000);
  assert.equal(periodOf(c), PERIODS.morning);
  const expected = [PERIODS.noon, PERIODS.night, PERIODS.morning];
  let prev = PERIODS.morning;
  for (const next of expected) {
    advanceClock(c, periodMs - 1);
    assert.equal(periodOf(c), prev);
    advanceClock(c, 1);
    assert.equal(periodOf(c), next);
    prev = next;
  }
  assert.deepEqual(clockReading(c), { day: 1, hour: 5, minute: 0 });
});

test('夜が日をまたいでも periodStamp は1つ', () => {
  assert.equal(periodStamp(at(0, 23)), periodStamp(at(1, 2)));
  assert.notEqual(periodStamp(at(1, 2)), periodStamp(at(1, 5)));
  assert.notEqual(periodStamp(at(1, S.noon)), periodStamp(at(0, S.noon)));
  const m = periodStamp(at(0, S.morning));
  assert.equal(periodStamp(at(0, S.noon)), m + 1);
  assert.equal(periodStamp(at(0, S.night)), m + 2);
  assert.equal(periodStamp(at(1, S.morning)), m + 3);
});

test('nearestPeriodBoundary: 区切りちょうどはずれ 0・after がその時間帯・before が1つ前', () => {
  const cases = [
    [S.morning, PERIODS.morning, PERIODS.night],
    [S.noon, PERIODS.noon, PERIODS.morning],
    [S.night, PERIODS.night, PERIODS.noon],
  ];
  for (const [hour, after, before] of cases) {
    for (const day of [0, 1]) {
      assert.deepEqual(nearestPeriodBoundary(at(day, hour)), { before, after, offsetMs: 0 });
    }
  }
});

test('nearestPeriodBoundary: 区切りの前は負・後は正のずれ', () => {
  const half = HOUR_MS / 2;
  const before = nearestPeriodBoundary(at(0, S.noon - 1, 30));
  assert.equal(before.after, PERIODS.noon);
  assert.equal(before.before, PERIODS.morning);
  assert.equal(before.offsetMs, -half);
  const after = nearestPeriodBoundary(at(0, S.noon, 30));
  assert.equal(after.after, PERIODS.noon);
  assert.equal(after.offsetMs, half);
});

test('nearestPeriodBoundary: 日をまたぐ所（朝の始まりの前後）', () => {
  for (const day of [0, 1]) {
    const b = nearestPeriodBoundary(at(day, S.morning - 1));
    assert.equal(b.before, PERIODS.night);
    assert.equal(b.after, PERIODS.morning);
    assert.equal(b.offsetMs, -HOUR_MS);
    const a = nearestPeriodBoundary(at(day, S.morning + 1));
    assert.equal(a.after, PERIODS.morning);
    assert.equal(a.offsetMs, HOUR_MS);
  }
  const late = nearestPeriodBoundary(at(0, S.night + 1));
  assert.equal(late.after, PERIODS.night);
  assert.equal(late.offsetMs, HOUR_MS);
});

test('nearestPeriodBoundary: 絶対値は一日の半分以下', () => {
  for (let m = 0; m < 24 * 60; m += 7) {
    const b = nearestPeriodBoundary(at(0, 0, m));
    assert.ok(Math.abs(b.offsetMs) <= CLOCK.dayMs / 2);
  }
});

test('msSincePeriodStart: 始まりからの経過（日をまたぐ）', () => {
  assert.equal(msSincePeriodStart(at(0, S.morning), PERIODS.morning), 0);
  assert.equal(msSincePeriodStart(at(0, S.morning + 1), PERIODS.morning), HOUR_MS);
  assert.equal(msSincePeriodStart(at(1, S.night + 4), PERIODS.night), hoursToMs(4));
  assert.equal(msSincePeriodStart(at(1, 1), PERIODS.night), hoursToMs(24 - S.night + 1));
  const justBeforeNight = msSincePeriodStart(at(0, S.night - 1, 59), PERIODS.night);
  assert.ok(justBeforeNight < CLOCK.dayMs && justBeforeNight > CLOCK.dayMs - HOUR_MS);
});

test('msBetweenPeriodStarts: 始まりから次の始まりまでの長さ', () => {
  assert.equal(msBetweenPeriodStarts(PERIODS.morning, PERIODS.night), hoursToMs(S.night - S.morning));
  assert.equal(msBetweenPeriodStarts(PERIODS.night, PERIODS.morning), hoursToMs(24 - S.night + S.morning));
  assert.equal(msBetweenPeriodStarts(PERIODS.noon, PERIODS.noon), CLOCK.dayMs);
});
