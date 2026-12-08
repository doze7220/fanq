/**
 * 責務: 街の上で殴り合っている人の絵（動きの鍵とコマ）を、試合の経過時間と組の中の添字から選ぶ。
 * ルールの状態は持たず、渡された値だけで決める。oz を import しない。
 */
import { STREET_FIGHT_VIEW } from '../tuning.js';

/**
 * 殴り合う絵の焼き付けに使う動きの鍵の一覧（STREET_FIGHT_VIEW.brawlPoses の重ならない鍵）。
 * シーンの init がこれを焼き付けに足す。
 * @type {readonly string[]}
 */
export const BRAWL_POSE_KEYS = Object.freeze([...new Set(STREET_FIGHT_VIEW.brawlPoses)]);

/**
 * 殴り合っている人の絵を選ぶ。時間だけで切り替える（戦う人の状態 action は見ない）。
 * 並びの添字 = (floor(nowMs / brawlPoseMs) + side × brawlSideShift) を並びの長さで割った余り（負にならないようにする）。
 * 絵は1コマの絵だけなので frame は常に 0。
 * @param {number} nowMs 試合の経過時間（ミリ秒。streetFighters の nowMs をそのまま渡す）
 * @param {number} side 組の中の添字（0 が見せた側・1 が見せられた側。streetFighters の side をそのまま渡す）
 * @returns {{ poseKey: string, frame: number }} 動きの鍵とコマ
 */
export function brawlPose(nowMs, side) {
  const { brawlPoses, brawlPoseMs, brawlSideShift } = STREET_FIGHT_VIEW;
  const n = brawlPoses.length;
  const step = Math.floor(nowMs / brawlPoseMs) + side * brawlSideShift;
  return { poseKey: brawlPoses[((step % n) + n) % n], frame: 0 };
}
