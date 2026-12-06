/** 責務: 入口まで歩く道のり（js/rules/townPath.js）の、道のりの探索（両端・1マスずつ・通れる所だけ・着けないとき）と、道のりに沿った歩き（着く・行き過ぎない・壁で詰まらない）を確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { NPC, CLOCK } from '../js/tuning.js';
import { parseTownMap, TOWN_MAP } from '../js/rules/townMap.js';
import { canStand } from '../js/rules/walkable.js';
import { createPerson } from '../js/rules/people.js';
import { standCandidates } from '../js/rules/npcWander.js';
import { findPath, stepAlongPath } from '../js/rules/townPath.js';

/**
 * 検証用の地図（12列×6行。列8 に置き物の縦の壁。行3 だけ切れ目）。
 * @returns {Readonly<object>} 地図
 */
function gapMap() {
  return parseTownMap([
    ',,,,,,,,u,,,',
    ',,,,,,,,u,,,',
    ',,,,,,,,u,,,',
    ',,,,,@,,,,,,',
    ',,,,,,,,u,,,',
    ',,,,,,,,u,,,',
  ]);
}

/**
 * 検証用の完全に閉じた壁の地図（切れ目なし）。
 * @returns {Readonly<object>} 地図
 */
function closedMap() {
  return parseTownMap([
    ',,,,,,,,u,,,',
    ',,,,,,,,u,,,',
    ',,,,,,,,u,,,',
    ',,,,,@,,u,,,',
    ',,,,,,,,u,,,',
    ',,,,,,,,u,,,',
  ]);
}

/**
 * マスの足元の点を返す。
 * @param {object} map 地図
 * @param {number} col 列
 * @param {number} row 行
 * @returns {{ x: number, y: number }} 点
 */
function foot(map, col, row) {
  return { x: col * map.tileDots + map.tileDots / 2, y: (row + 1) * map.tileDots };
}

test('findPath: 壁の向こうへ、両端を含み1マスずつ・通れる所だけ・切れ目を通る', () => {
  const map = gapMap();
  const from = foot(map, 2, 1);
  const path = findPath(map, from.x, from.y, 10, 1);
  assert.ok(path);
  assert.deepEqual(path[0], from);
  assert.deepEqual(path[path.length - 1], foot(map, 10, 1));
  for (let i = 0; i < path.length; i += 1) {
    assert.equal(canStand(map, path[i].x, path[i].y), true);
    if (i === 0) continue;
    const dx = Math.abs(path[i].x - path[i - 1].x);
    const dy = Math.abs(path[i].y - path[i - 1].y);
    assert.ok((dx === map.tileDots && dy === 0) || (dx === 0 && dy === map.tileDots));
  }
  assert.ok(path.some((p) => p.x === foot(map, 8, 3).x && p.y === foot(map, 8, 3).y));
});

test('findPath: 閉じた壁の向こうは null・同じマスなら点1つ・立てない始まりは null', () => {
  const closed = closedMap();
  const from = foot(closed, 2, 1);
  assert.equal(findPath(closed, from.x, from.y, 10, 1), null);
  const map = gapMap();
  const same = findPath(map, from.x + 1, from.y, 2, 1);
  assert.deepEqual(same, [from]);
  const wall = foot(map, 8, 1);
  assert.equal(findPath(map, wall.x, wall.y, 2, 1), null);
});

test('findPath: 本番の地図で、立てる点からダイナーとモーテルの入口への道のりがある', () => {
  const cands = standCandidates(TOWN_MAP);
  assert.ok(cands.length > 0);
  for (const i of [0, 7, 31, 100, cands.length - 1]) {
    const p = cands[Math.min(i, cands.length - 1)];
    for (const place of ['diner', 'motel']) {
      const e = TOWN_MAP.entrances[place];
      const path = findPath(TOWN_MAP, p.x, p.y, e.col, e.row);
      assert.ok(path, `${place} への道のりが無い（添字 ${i}）`);
      for (const q of path) assert.equal(canStand(TOWN_MAP, q.x, q.y), true);
    }
  }
});

/**
 * 道のりを刻み dt ずつ歩き、毎回 canStand が真で1回の動きが上限以下であることを確かめ、終わりの人を返す。
 * @param {object} map 地図
 * @param {{ x: number, y: number }} start 始まりの足元の点
 * @param {number} goalCol 目的の列
 * @param {number} goalRow 目的の行
 * @param {number} dt 刻み（ミリ秒）
 * @returns {{ person: object, goal: { x: number, y: number }, arrived: boolean }} 結果
 */
function walkAll(map, start, goalCol, goalRow, dt) {
  const path = findPath(map, start.x, start.y, goalCol, goalRow);
  assert.ok(path);
  const goal = path[path.length - 1];
  const person = createPerson({ id: 1, x: start.x, y: start.y, look: 1 });
  let arrived = false;
  for (let n = 0; n < 100000 && !arrived; n += 1) {
    const bx = person.x;
    const by = person.y;
    arrived = stepAlongPath(map, person, path, NPC.walkSpeed, dt);
    assert.equal(canStand(map, person.x, person.y), true);
    assert.ok(Math.hypot(person.x - bx, person.y - by) <= (NPC.walkSpeed * dt) / 1000 + 1e-9);
  }
  return { person, goal, arrived };
}

test('stepAlongPath: 1/60秒刻みでも早回しの刻みでも、壁で詰まらず終わりの点にちょうど着く', () => {
  const map = gapMap();
  for (const dt of [1000 / 60, CLOCK.fastForwardStepMs]) {
    const r = walkAll(map, foot(map, 2, 1), 10, 1, dt);
    assert.equal(r.arrived, true);
    assert.ok(Math.abs(r.person.x - r.goal.x) <= 1e-6);
    assert.ok(Math.abs(r.person.y - r.goal.y) <= 1e-6);
  }
});

test('stepAlongPath: マスの中の半端な位置から始めても着く', () => {
  const map = gapMap();
  const start = { x: 2 * map.tileDots + 3, y: 2 * map.tileDots + 5 };
  assert.equal(canStand(map, start.x, start.y), true);
  for (const dt of [1000 / 60, CLOCK.fastForwardStepMs]) {
    const r = walkAll(map, start, 10, 1, dt);
    assert.equal(r.arrived, true);
    assert.ok(Math.abs(r.person.x - r.goal.x) <= 1e-6);
    assert.ok(Math.abs(r.person.y - r.goal.y) <= 1e-6);
  }
});
