/** 責務: 殴り合う絵の選び方（brawlPose・BRAWL_POSE_KEYS）の、鍵・パンチの絵が両側に出ること・同じ入力なら同じ絵・コマの決まりを確かめる。 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { brawlPose, BRAWL_POSE_KEYS } from '../js/view/brawlPose.js';
import { PERSON_POSES } from '../js/view/personArt.js';
import { STREET_FIGHT_VIEW } from '../js/tuning.js';

/** パンチの絵の鍵。 */
const PUNCH_KEYS = ['attack', 'straight'];

/**
 * 1周（並びの長さ × 1つの絵の時間）の間、各コマの真ん中の時刻で選ばれる絵の鍵を集める。
 * @param {number} side 組の中の添字
 * @returns {string[]} 選ばれた鍵（コマ順）
 */
function oneCycle(side) {
  const { brawlPoses, brawlPoseMs } = STREET_FIGHT_VIEW;
  return brawlPoses.map((_, i) => brawlPose(i * brawlPoseMs + brawlPoseMs / 2, side).poseKey);
}

test('BRAWL_POSE_KEYS はすべて PERSON_POSES の鍵で、配列でない1コマの絵で、重ならない', () => {
  assert.ok(BRAWL_POSE_KEYS.length > 0);
  for (const key of BRAWL_POSE_KEYS) {
    assert.ok(Object.prototype.hasOwnProperty.call(PERSON_POSES, key), key);
    assert.equal(Array.isArray(PERSON_POSES[key]), false, key);
  }
  assert.equal(new Set(BRAWL_POSE_KEYS).size, BRAWL_POSE_KEYS.length);
  for (const key of STREET_FIGHT_VIEW.brawlPoses) assert.ok(BRAWL_POSE_KEYS.includes(key));
});

test('1周の間に、組の添字 0 と 1 のどちらにもパンチの絵が選ばれる', () => {
  for (const side of [0, 1]) {
    assert.ok(oneCycle(side).some((key) => PUNCH_KEYS.includes(key)), `side ${side}`);
  }
});

test('同じ時刻と添字なら同じ絵で、frame は 0', () => {
  for (const side of [0, 1]) {
    for (let ms = 0; ms < 5000; ms += 137) {
      const a = brawlPose(ms, side);
      assert.deepEqual(a, brawlPose(ms, side));
      assert.equal(a.frame, 0);
      assert.ok(BRAWL_POSE_KEYS.includes(a.poseKey));
    }
  }
});
