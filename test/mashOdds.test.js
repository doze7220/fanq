/** 責務: 人間（オート連打）vs NPC の連打バトルの勝ちやすさの目盛り（Z 秒間8回で8割以上・X 秒間5回で4〜6割・C 秒間3回で2割以下）に勝率が入っていることを、300人の名簿との描画なしの戦闘で確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { runAutoMashBattle } from '../js/rules/autoMashBattle.js';
import { playerStats, rollNpcStats } from '../js/rules/fighterStats.js';
import { rollNpcStyle } from '../js/rules/npcFighting.js';
import { createRng, nextSeed } from '../js/rules/rng.js';
import { DEV_MASH } from '../js/tuning.js';

/**
 * 名簿の人数。
 * @type {number}
 */
const ROSTER_SIZE = 300;

/**
 * 名簿（NPC のステータスと戦い方）を作る乱数の種。
 * @type {number}
 */
const ROSTER_SEED = 12345;

/**
 * 試合ごとの NPC の戦い方の乱数の種を引く乱数の種。
 * @type {number}
 */
const BATTLE_SEED = 67890;

/**
 * 勝ちやすさの目盛り（勝率の範囲）。z は秒間8回、x は秒間5回、c は秒間3回のオート連打。
 * @type {Readonly<{ z: { min: number, max: number }, x: { min: number, max: number }, c: { min: number, max: number } }>}
 */
const ODDS_RANGE = Object.freeze({
  z: Object.freeze({ min: 0.8, max: 1 }),
  x: Object.freeze({ min: 0.4, max: 0.6 }),
  c: Object.freeze({ min: 0, max: 0.2 }),
});

/**
 * 街の createTown と同じ引き方（NPC ごとに stats → style の順）で名簿を作り、試合の種を別の乱数から NPC ごとに1つ引く。
 * @returns {{ stats: object, style: object, seed: number }[]} 名簿
 */
function createRoster() {
  const rng = createRng(ROSTER_SEED);
  const battleRng = createRng(BATTLE_SEED);
  const roster = [];
  for (let i = 0; i < ROSTER_SIZE; i++) {
    const stats = rollNpcStats(rng);
    const style = rollNpcStyle(rng);
    roster.push({ stats, style, seed: nextSeed(battleRng) });
  }
  return roster;
}

/**
 * 名簿の全員と、ある速さのオート連打で戦って勝率を求める（勝率 = 勝ち ÷ 試合数。引き分けも試合数に含む）。
 * @param {number} perSec オート連打の秒間の回数
 * @returns {{ wins: number, losses: number, draws: number, rate: number }} 結果
 */
function measureOdds(perSec) {
  let wins = 0;
  let losses = 0;
  let draws = 0;
  for (const npc of createRoster()) {
    const outcome = runAutoMashBattle({
      player: { stats: playerStats() },
      npc: { stats: npc.stats, style: npc.style },
      perSec,
      seed: npc.seed,
    });
    if (outcome.winner === 0) wins += 1;
    else if (outcome.winner === 1) losses += 1;
    else draws += 1;
  }
  return { wins, losses, draws, rate: wins / ROSTER_SIZE };
}

/**
 * 勝率が範囲に入っていることを確かめ、結果を診断に出す。
 * @param {import('node:test').TestContext} t テストの文脈
 * @param {string} name 速さの名前（z・x・c）
 * @param {number} perSec 秒間の回数
 */
function checkOdds(t, name, perSec) {
  const { wins, losses, draws, rate } = measureOdds(perSec);
  const range = ODDS_RANGE[name];
  t.diagnostic(`${name} 秒間${perSec}回: 勝ち ${wins} 負け ${losses} 引き分け ${draws} 勝率 ${rate.toFixed(3)}`);
  assert.ok(
    rate >= range.min && rate <= range.max,
    `${name}（秒間${perSec}回）の勝率 ${rate.toFixed(3)} が範囲 ${range.min}〜${range.max} に入っていません`,
  );
}

test('Z（秒間8回）の勝率は 0.8 以上', (t) => {
  checkOdds(t, 'z', DEV_MASH.perSec.z);
});

test('X（秒間5回）の勝率は 0.4〜0.6', (t) => {
  checkOdds(t, 'x', DEV_MASH.perSec.x);
});

test('C（秒間3回）の勝率は 0.2 以下', (t) => {
  checkOdds(t, 'c', DEV_MASH.perSec.c);
});
