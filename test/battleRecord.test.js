/** 責務: 開発用の戦闘の戦績（js/rules/battleRecord.js）の足し方・勝率・試合 0 のときを確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBattleRecord, addBattleResult, battleRecordSummary } from '../js/rules/battleRecord.js';

test('作った直後はすべて 0 で、勝率は null', () => {
  const s = battleRecordSummary(createBattleRecord());
  assert.deepEqual(s, { wins: 0, losses: 0, draws: 0, total: 0, winRate: null });
});

test('勝ち・負け・引き分けがそれぞれの数に足される', () => {
  const r = createBattleRecord();
  addBattleResult(r, 0);
  assert.deepEqual(r, { wins: 1, losses: 0, draws: 0 });
  addBattleResult(r, 1);
  assert.deepEqual(r, { wins: 1, losses: 1, draws: 0 });
  addBattleResult(r, null);
  assert.deepEqual(r, { wins: 1, losses: 1, draws: 1 });
});

test('勝ち3・負け1・引き分け1で total 5・勝率 0.6', () => {
  const r = createBattleRecord();
  for (const w of [0, 0, 1, null, 0]) addBattleResult(r, w);
  const s = battleRecordSummary(r);
  assert.equal(s.total, 5);
  assert.equal(s.winRate, 0.6);
});

test('全勝は 1、全部引き分けは 0', () => {
  const a = createBattleRecord();
  addBattleResult(a, 0);
  addBattleResult(a, 0);
  assert.equal(battleRecordSummary(a).winRate, 1);
  const b = createBattleRecord();
  addBattleResult(b, null);
  addBattleResult(b, null);
  assert.equal(battleRecordSummary(b).winRate, 0);
});

test('summary は新しいオブジェクトで、書き換えても戦績は変わらない', () => {
  const r = createBattleRecord();
  addBattleResult(r, 0);
  const s = battleRecordSummary(r);
  s.wins = 99;
  assert.equal(r.wins, 1);
  assert.notEqual(battleRecordSummary(r), s);
});
