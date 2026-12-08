/** 責務: NPC のうろつき（js/rules/npcWander.js）の行き先の候補・止まる／歩く・着く・止められたときの選び直し・街での歩きを確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { NPC } from '../js/tuning.js';
import { createRng } from '../js/rules/rng.js';
import { parseTownMap, TOWN_MAP } from '../js/rules/townMap.js';
import { canStand } from '../js/rules/walkable.js';
import { createPerson } from '../js/rules/people.js';
import { createWander, updateWander, standCandidates, stopWander } from '../js/rules/npcWander.js';

/**
 * 検証用の壁つきの地図（12列×6行。列8 に置き物（ゴミ箱）の壁。それ以外は歩道）。
 * @returns {Readonly<object>} 地図
 */
function wallMap() {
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
 * うろつきの状態を持つ NPC を作る。
 * @param {number} x 足元のx
 * @param {number} y 足元のy
 * @returns {object} NPC
 */
function makeNpc(x, y) {
  const npc = createPerson({ id: 1, x, y, look: 1 });
  npc.wander = createWander();
  return npc;
}

test('standCandidates: すべて canStand が真で、建物・置き物のマスの点を含まない', () => {
  const map = wallMap();
  const list = standCandidates(map);
  assert.ok(list.length > 0);
  for (const p of list) assert.equal(canStand(map, p.x, p.y), true);
  // 置き物（列8）の点は無い。歩道（列7）の点はある。
  assert.equal(list.some((p) => Math.floor(p.x / map.tileDots) === 8), false);
  assert.equal(list.some((p) => Math.floor(p.x / map.tileDots) === 7), true);
  // 本番の地図でも、建物の記号（屋根の帯を除く）の点は canStand だけで決まる。
  for (const p of standCandidates(TOWN_MAP)) assert.equal(canStand(TOWN_MAP, p.x, p.y), true);
  const all = TOWN_MAP.cols * TOWN_MAP.rows;
  assert.ok(standCandidates(TOWN_MAP).length < all);
});

test('rest: restLeft が尽きるまで止まり、尽きると行き先を持って walk になる', () => {
  const map = wallMap();
  const cands = standCandidates(map);
  const rng = createRng(1);
  const npc = makeNpc(40, 56);
  npc.wander.restLeft = 100;
  updateWander(map, npc, rng, 60, cands);
  assert.equal(npc.wander.mode, 'rest');
  assert.equal(npc.wander.restLeft, 40);
  assert.equal(npc.wander.target, null);
  updateWander(map, npc, rng, 60, cands);
  assert.equal(npc.wander.mode, 'walk');
  assert.ok(npc.wander.target !== null);
  assert.ok(cands.some((p) => p.x === npc.wander.target.x && p.y === npc.wander.target.y));
});

test('walk: 行き先に着くと rest になり、止まる時間は restMinMs〜restMaxMs', () => {
  const map = wallMap();
  const cands = standCandidates(map);
  const rng = createRng(2);
  const npc = makeNpc(40, 56);
  npc.wander.mode = 'walk';
  npc.wander.target = { x: 56, y: 56 };
  let ticks = 0;
  while (npc.wander.mode === 'walk' && ticks < 1000) {
    updateWander(map, npc, rng, 50, cands);
    ticks += 1;
  }
  assert.equal(npc.wander.mode, 'rest');
  assert.ok(Math.abs(npc.x - 56) <= NPC.arriveDots);
  assert.ok(npc.wander.restLeft >= NPC.restMinMs && npc.wander.restLeft <= NPC.restMaxMs);
  // 止まっている間は動かない。
  const before = { x: npc.x, y: npc.y };
  updateWander(map, npc, rng, 50, cands);
  assert.equal(npc.moving, false);
  assert.deepEqual({ x: npc.x, y: npc.y }, before);
});

test('walk: 壁に止められ続けて stuckMs を超えたら、行き先を選び直す', () => {
  const map = wallMap();
  const behindWall = { x: 170, y: 56 };
  const cands = [{ x: 24, y: 56 }];
  const rng = createRng(3);
  const npc = makeNpc(40, 56);
  npc.wander.mode = 'walk';
  npc.wander.target = { ...behindWall };
  const dt = 50;
  let firstBlockedAt = null;
  let changedAt = null;
  for (let i = 0; i < 400; i += 1) {
    updateWander(map, npc, rng, dt, cands);
    if (firstBlockedAt === null && npc.wander.blockedTime > 0) firstBlockedAt = i;
    if (npc.wander.target.x !== behindWall.x) {
      changedAt = i;
      break;
    }
  }
  assert.notEqual(firstBlockedAt, null);
  assert.notEqual(changedAt, null);
  // 止められてから、stuckMs を超えるまでは選び直さない。
  assert.ok((changedAt - firstBlockedAt) * dt >= NPC.stuckMs);
  assert.ok((changedAt - firstBlockedAt) * dt <= NPC.stuckMs + dt * 2);
  assert.deepEqual(npc.wander.target, { x: 24, y: 56 });
  assert.equal(npc.wander.blockedTime, 0);
});

test('walk: 歩き続けた時間が maxWalkMs を超えたら選び直す', () => {
  const map = wallMap();
  const cands = [{ x: 24, y: 56 }];
  const rng = createRng(4);
  const npc = makeNpc(40, 56);
  npc.wander.mode = 'walk';
  npc.wander.target = { x: 100, y: 56 };
  npc.wander.walkTime = NPC.maxWalkMs - 10;
  updateWander(map, npc, rng, 50, cands);
  assert.deepEqual(npc.wander.target, { x: 24, y: 56 });
  assert.equal(npc.wander.walkTime, 0);
});

test('本番の地図で NPC 1人を3分進める: 毎ティック立てる位置にいて、始めの位置から動く', () => {
  const run = () => {
    const rng = createRng(12345);
    const cands = standCandidates(TOWN_MAP);
    const start = cands[rng.int(cands.length)];
    const npc = makeNpc(start.x, start.y);
    const dt = 1000 / 60;
    const trace = [];
    let maxDist = 0;
    for (let i = 0; i < 180 * 60; i += 1) {
      updateWander(TOWN_MAP, npc, rng, dt, cands);
      assert.equal(canStand(TOWN_MAP, npc.x, npc.y), true, `tick ${i}`);
      maxDist = Math.max(maxDist, Math.hypot(npc.x - start.x, npc.y - start.y));
      if (i % 600 === 0) trace.push([npc.x, npc.y]);
    }
    return { trace, maxDist };
  };
  const a = run();
  assert.ok(a.maxDist > 32);
  // 同じ種なら同じ動き。
  assert.deepEqual(run().trace, a.trace);
});

test('stopWander: 止まって位置を変えず、行き先を空にし、次の updateWander で行き先を選び直す', () => {
  const map = wallMap();
  const cands = standCandidates(map);
  const rng = createRng(6);
  const npc = makeNpc(40, 56);
  npc.wander.mode = 'walk';
  npc.wander.target = { x: 100, y: 56 };
  npc.wander.walkTime = 300;
  npc.wander.blockedTime = 20;
  updateWander(map, npc, rng, 50, cands);
  assert.equal(npc.moving, true);
  const before = { x: npc.x, y: npc.y };
  stopWander(map, npc, 50);
  assert.equal(npc.moving, false);
  assert.deepEqual({ x: npc.x, y: npc.y }, before);
  assert.deepEqual(npc.wander, { mode: 'rest', target: null, restLeft: 0, walkTime: 0, blockedTime: 0 });
  updateWander(map, npc, rng, 50, cands);
  assert.equal(npc.wander.mode, 'walk');
  assert.ok(npc.wander.target !== null);
});

/**
 * 止まっていて残り時間 0 の NPC に updateWander を1回呼び、選ばれた行き先を返す。
 * @param {object} map 街の地図
 * @param {number} seed 乱数の種
 * @param {{ x: number, y: number }[]} cands 候補
 * @param {object} [options] updateWander の options
 * @returns {{ x: number, y: number }} 選ばれた行き先
 */
function pickOnce(map, seed, cands, options) {
  const npc = makeNpc(40, 56);
  updateWander(map, npc, createRng(seed), 50, cands, options);
  return npc.wander.target;
}

test('home: homeRatio 1 なら行き先は必ず home から、0 なら必ず candidates から選ばれる', () => {
  const map = wallMap();
  const home = [{ x: 24, y: 56 }];
  const cands = [{ x: 56, y: 56 }];
  for (let seed = 1; seed <= 30; seed += 1) {
    assert.deepEqual(pickOnce(map, seed, cands, { home, homeRatio: 1 }), home[0]);
    assert.deepEqual(pickOnce(map, seed, cands, { home, homeRatio: 0 }), cands[0]);
  }
});

test('home: 無い・空のときは今までと同じ乱数の引き方（同じ種で同じ行き先・同じ次の乱数）', () => {
  const map = wallMap();
  const cands = standCandidates(map);
  for (let seed = 1; seed <= 10; seed += 1) {
    const rngA = createRng(seed);
    const rngB = createRng(seed);
    const rngC = createRng(seed);
    const a = makeNpc(40, 56);
    const b = makeNpc(40, 56);
    const c = makeNpc(40, 56);
    updateWander(map, a, rngA, 50, cands);
    updateWander(map, b, rngB, 50, cands, { home: null, homeRatio: 1 });
    updateWander(map, c, rngC, 50, cands, { home: [], homeRatio: 1 });
    assert.deepEqual(b.wander.target, a.wander.target);
    assert.deepEqual(c.wander.target, a.wander.target);
    const nextA = rngA.next();
    assert.equal(rngB.next(), nextA);
    assert.equal(rngC.next(), nextA);
  }
});

test('home: あるときは行き先を選ぶ前に next() を1回引く', () => {
  const map = wallMap();
  const home = [{ x: 24, y: 56 }];
  const cands = [{ x: 56, y: 56 }];
  const rng = createRng(7);
  const ref = createRng(7);
  const npc = makeNpc(40, 56);
  updateWander(map, npc, rng, 50, cands, { home, homeRatio: 1 });
  ref.next();
  ref.int(1); // home の1点から選ぶ int
  assert.equal(rng.next(), ref.next());
});
