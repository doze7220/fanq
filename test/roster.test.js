/** 責務: 街の顔ぶれ（js/rules/roster.js）の名前の表・NPC ごとの値・ID の並び・頭文字からの選び方を確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAYER_ID, PLAYER_NAME, NPC_NAMES, npcIds, npcProfile, npcIdFromInitial } from '../js/rules/roster.js';
import { playerStats } from '../js/rules/fighterStats.js';
import { NPC, NPC_SMARTS, NPC_TERRITORIES, TERRITORY } from '../js/tuning.js';

test('名前の表は10個で頭文字が順に A〜J、プレイヤーは YOU・番号 0', () => {
  assert.equal(NPC_NAMES.length, 10);
  assert.deepEqual(NPC_NAMES.map((n) => n[0]), 'ABCDEFGHIJ'.split(''));
  assert.equal(PLAYER_NAME, 'YOU');
  assert.equal(PLAYER_ID, 0);
});

test('NPC_SMARTS は名前の表と同じ長さで、ID 順に下がり、0〜1 で、最後（JOE）が 0.2', () => {
  assert.equal(NPC_SMARTS.length, NPC_NAMES.length);
  for (let i = 1; i < NPC_SMARTS.length; i++) assert.ok(NPC_SMARTS[i - 1] > NPC_SMARTS[i]);
  for (const s of NPC_SMARTS) assert.ok(s >= 0 && s <= 1);
  assert.equal(NPC_SMARTS[NPC_SMARTS.length - 1], 0.2);
});

test('npcProfile は名前・look・smarts・プレイヤーと同じステータスを返し、呼ぶたびに別のオブジェクト', () => {
  for (let id = 1; id <= NPC_NAMES.length; id++) {
    const p = npcProfile(id);
    assert.equal(p.name, NPC_NAMES[id - 1]);
    assert.equal(p.look, id);
    assert.equal(p.smarts, NPC_SMARTS[id - 1]);
    assert.deepEqual(p.stats, playerStats());
  }
  assert.notEqual(npcProfile(1), npcProfile(1));
  assert.notEqual(npcProfile(1).stats, npcProfile(1).stats);
  assert.equal(npcProfile(10).name, 'JOE');
});

test('縄張りの割り当て：ACE〜EDDIE が縄張り持ち・FINN〜JOE が歩き回る NPC で、5か所に1人ずつ', () => {
  assert.equal(NPC_TERRITORIES.length, NPC_NAMES.length);
  for (let id = 1; id <= NPC_NAMES.length; id++) {
    const t = npcProfile(id).territory;
    assert.equal(t.keeper, id <= 5);
    assert.ok(t.index >= 0 && t.index < TERRITORY.rects.length);
  }
  for (let index = 0; index < TERRITORY.rects.length; index++) {
    const here = NPC_NAMES.map((_, i) => npcProfile(i + 1).territory).filter((t) => t.index === index);
    assert.equal(here.filter((t) => t.keeper).length, 1);
    assert.equal(here.filter((t) => !t.keeper).length, 1);
  }
});

test('npcProfile(1).territory は呼ぶたびに別のオブジェクト', () => {
  assert.notEqual(npcProfile(1).territory, npcProfile(1).territory);
  assert.deepEqual(npcProfile(1).territory, { index: 0, keeper: true });
});

test('npcProfile は範囲外の ID で Error', () => {
  for (const bad of [0, -1, NPC_NAMES.length + 1, 1.5, NaN, '1', null, undefined]) {
    assert.throws(() => npcProfile(bad), Error);
  }
});

test('npcIds は 1 から npcCount の並びで、範囲外は Error', () => {
  assert.deepEqual(npcIds(0), []);
  assert.deepEqual(npcIds(3), [1, 2, 3]);
  assert.deepEqual(npcIds(NPC_NAMES.length), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  for (const bad of [-1, NPC_NAMES.length + 1, 1.5, NaN, '3']) {
    assert.throws(() => npcIds(bad), Error);
  }
});

test('npcIdFromInitial は頭文字（大小無視）で選び、合わなければ npcCount', () => {
  const n = NPC_NAMES.length;
  assert.equal(npcIdFromInitial('A', n), 1);
  assert.equal(npcIdFromInitial('j', n), 10);
  for (const bad of [null, '', 'K', 'AB']) assert.equal(npcIdFromInitial(bad, n), n);
  assert.equal(npcIdFromInitial('E', 3), 3);
});

test('NPC.count は表の長さ以下で、既定の引数の npcIds・npcIdFromInitial が NPC.count に従う', () => {
  assert.ok(NPC.count <= NPC_NAMES.length);
  assert.ok(NPC.count <= NPC_SMARTS.length);
  assert.deepEqual(npcIds(), Array.from({ length: NPC.count }, (_, i) => i + 1));
  for (const bad of [null, 'K']) assert.equal(npcIdFromInitial(bad), NPC.count);
});
