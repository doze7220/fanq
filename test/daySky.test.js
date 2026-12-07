/** 責務: 空の見え方の割合（js/rules/daySky.js）の、色の移り・太陽と月の弧の進み・星の出方・まとめの口を確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { CLOCK, SKY } from '../js/tuning.js';
import { PERIODS, HOUR_MS } from '../js/rules/clock.js';
import {
  skyBlend,
  periodWeight,
  starAmount,
  celestialArcs,
  skyReading,
} from '../js/rules/daySky.js';

/** 時間帯の始まりの時。 */
const S = CLOCK.periodStartHours;
/** 色が移る時間（時間）。 */
const B = SKY.blendHours;
/** 許し幅。 */
const EPS = 1e-9;

/**
 * 指定の日・時・分の時刻を作る。
 * @param {number} day 日
 * @param {number} hour 時（小数可）
 * @param {number} [minute] 分
 * @returns {{ ms: number }} 時刻
 */
function at(day, hour, minute = 0) {
  return { ms: day * CLOCK.dayMs + hour * HOUR_MS + (minute * HOUR_MS) / 60 };
}

/**
 * 小数の比べ（許し幅つき）。
 * @param {number} actual 実際
 * @param {number} expected 期待
 * @returns {void}
 */
function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < EPS, `${actual} != ${expected}`);
}

/** 時間帯の真ん中の時（夜は日をまたぐので 24 を超える）。 */
const MID = {
  morning: (S.morning + S.noon) / 2,
  noon: (S.noon + S.night) / 2,
  night: (S.night + S.morning + 24) / 2,
};

test('時間帯の真ん中では、その時間帯の色だけ', () => {
  for (const day of [0, 1]) {
    for (const p of Object.values(PERIODS)) {
      const blend = skyBlend(at(day, MID[p]));
      assert.equal(blend.from, p);
      assert.equal(blend.to, p);
      near(periodWeight(blend, p), 1);
      for (const q of Object.values(PERIODS)) {
        if (q !== p) near(periodWeight(blend, q), 0);
      }
    }
  }
});

test('境目ちょうどで前後が0.5ずつ、前後 blendHours で片方だけ', () => {
  const bounds = [
    { h: S.morning, before: PERIODS.night, after: PERIODS.morning },
    { h: S.noon, before: PERIODS.morning, after: PERIODS.noon },
    { h: S.night, before: PERIODS.noon, after: PERIODS.night },
  ];
  for (const day of [0, 1]) {
    for (const b of bounds) {
      const mid = skyBlend(at(day, b.h));
      assert.equal(mid.from, b.before);
      assert.equal(mid.to, b.after);
      near(mid.mix, 0.5);
      near(periodWeight(mid, b.before), 0.5);
      near(periodWeight(mid, b.after), 0.5);

      const pre = skyBlend(at(day, b.h - B));
      assert.equal(pre.from, b.before);
      near(periodWeight(pre, b.before), 1);
      near(periodWeight(pre, b.after), 0);

      const post = skyBlend(at(day, b.h + B));
      assert.equal(post.to, b.after);
      near(periodWeight(post, b.after), 1);
      near(periodWeight(post, b.before), 0);

      // 途中（境目の B/2 前で mix 0.25、B/2 後で 0.75）。blendHours の値によらず実行される。
      const q1 = skyBlend(at(day, b.h - B / 2));
      near(q1.mix, 0.25);
      const q3 = skyBlend(at(day, b.h + B / 2));
      near(q3.mix, 0.75);
    }
  }
});

test('太陽と月の進み', () => {
  let a = celestialArcs(at(0, S.morning));
  near(a.sunArc, 0);
  assert.equal(a.moonArc, null);

  a = celestialArcs(at(0, (S.morning + S.night) / 2));
  near(a.sunArc, 0.5);
  assert.equal(a.moonArc, null);

  a = celestialArcs(at(0, S.night));
  assert.equal(a.sunArc, null);
  near(a.moonArc, 0);

  a = celestialArcs(at(1, MID.night - 24));
  assert.equal(a.sunArc, null);
  near(a.moonArc, 0.5);

  // 1時間ずつ進めると増え続ける（左から右へ）
  let prev = -1;
  for (let h = S.morning; h < S.night; h++) {
    const arc = celestialArcs(at(0, h)).sunArc;
    assert.ok(arc > prev && arc < 1);
    assert.equal(celestialArcs(at(0, h)).moonArc, null);
    prev = arc;
  }
  prev = -1;
  for (let h = S.night; h < S.morning + 24; h++) {
    const arc = celestialArcs(at(0, h)).moonArc;
    assert.ok(arc > prev && arc < 1);
    assert.equal(celestialArcs(at(0, h)).sunArc, null);
    prev = arc;
  }
});

test('星の出方', () => {
  near(starAmount(skyBlend(at(1, MID.night - 24))), 1);
  near(starAmount(skyBlend(at(0, MID.noon))), 0);
  near(starAmount(skyBlend(at(0, S.night))), 0.5);
  // 夜へ移る間（境目の B/2 前）は夜の割合 0.25
  near(starAmount(skyBlend(at(0, S.night - B / 2))), 0.25);
  // 朝へ移る間（境目の B/2 後）は夜の割合が減って 0.25（from が夜）
  near(starAmount(skyBlend(at(1, S.morning + B / 2))), 0.25);
  near(starAmount(skyBlend(at(1, S.morning))), 0.5);
});

test('skyReading は各口の値をまとめて返す', () => {
  for (const hour of [S.morning, MID.noon, S.night - 0.25, MID.night - 24]) {
    const clock = at(1, hour);
    const blend = skyBlend(clock);
    const arcs = celestialArcs(clock);
    const r = skyReading(clock);
    assert.deepEqual(r, {
      from: blend.from,
      to: blend.to,
      mix: blend.mix,
      stars: starAmount(blend),
      sunArc: arcs.sunArc,
      moonArc: arcs.moonArc,
    });
  }
});
