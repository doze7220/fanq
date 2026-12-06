/** 責務: 街の状態（js/rules/town.js）の作り方・進め方（同じ種で同じ動き・立てる所だけを歩く・プレイヤーの歩き・戦う人の項目・コインのやり取り・戦闘の材料の取り出しと結果の受け取り）を確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { COIN, NPC, PERSON } from '../js/tuning.js';
import { TOWN_MAP, parseTownMap } from '../js/rules/townMap.js';
import { canStand } from '../js/rules/walkable.js';
import { playerStats } from '../js/rules/fighterStats.js';
import { askedBy } from '../js/rules/coinExchange.js';
import {
  createTown,
  stepTown,
  playerPresentCoin,
  playerRefuseCoin,
  beginPlayerFight,
  endPlayerFight,
} from '../js/rules/town.js';

/**
 * 1ティックの経過時間（ミリ秒。60 コマ／秒）。
 * @type {number}
 */
const DT = 1000 / 60;

/**
 * 歩く向きの入力なし（プレイヤーを歩かせない）。
 * @type {{ x: number, y: number }}
 */
const NONE = { x: 0, y: 0 };

/**
 * 全員の位置を並べた配列にする（比べる用）。
 * @param {object} town 街の状態
 * @returns {number[][]} [x, y] の配列
 */
function positions(town) {
  return town.people.map((p) => [p.x, p.y]);
}

test('createTown: 人数は npcCount に従い、プレイヤーが先頭で playerStart にいる', () => {
  const town = createTown({ seed: 1, npcCount: 5 });
  assert.equal(town.people.length, 6);
  assert.equal(town.people[0], town.player);
  assert.equal(town.player.id, 0);
  assert.equal(town.player.look, 0);
  assert.equal(town.player.x, TOWN_MAP.playerStart.x);
  assert.equal(town.player.y, TOWN_MAP.playerStart.y);
  town.people.slice(1).forEach((p, i) => {
    assert.equal(p.id, i + 1);
    assert.equal(p.look, i + 1);
    assert.ok(canStand(town.map, p.x, p.y));
  });
  assert.equal(createTown({ seed: 1 }).people.length, NPC.count + 1);
  assert.equal(createTown({ seed: 1, npcCount: 0 }).people.length, 1);
});

test('同じ種の街は同じ入力で同じ動きになり、違う種では違う', () => {
  const a = createTown({ seed: 7 });
  const b = createTown({ seed: 7 });
  const c = createTown({ seed: 8 });
  const input = { x: 1, y: 0 };
  for (let i = 0; i < 600; i += 1) {
    stepTown(a, input, DT);
    stepTown(b, input, DT);
    stepTown(c, input, DT);
  }
  assert.deepEqual(positions(a), positions(b));
  assert.notDeepEqual(positions(a), positions(c));
});

test('本番の地図で 20 人を 3 分進めても、毎ティック全員が立てる所にいて、NPC は動く', () => {
  const town = createTown({ seed: 123 });
  const starts = positions(town);
  const moved = new Array(town.people.length).fill(false);
  const ticks = Math.round((3 * 60 * 1000) / DT);
  for (let t = 0; t < ticks; t += 1) {
    stepTown(town, NONE, DT);
    town.people.forEach((p, i) => {
      assert.ok(canStand(town.map, p.x, p.y), `tick ${t} person ${i} (${p.x}, ${p.y})`);
      if (p.x !== starts[i][0] || p.y !== starts[i][1]) moved[i] = true;
    });
  }
  for (let i = 1; i < moved.length; i += 1) assert.ok(moved[i], `NPC ${i} が動いていない`);
  assert.equal(moved[0], false, '入力が無ければプレイヤーは動かない');
});

test('stepTown: プレイヤーが入力の向きに PERSON.walkSpeed で歩く', () => {
  const town = createTown({ seed: 3, npcCount: 0 });
  const x0 = town.player.x;
  const y0 = town.player.y;
  for (let i = 0; i < 6; i += 1) stepTown(town, { x: -1, y: 0 }, 100);
  assert.ok(Math.abs(town.player.x - (x0 - PERSON.walkSpeed * 0.6)) < 1e-6);
  assert.equal(town.player.y, y0);
  assert.equal(town.player.facing, 'left');
  assert.equal(town.player.moving, true);
  stepTown(town, NONE, 100);
  assert.equal(town.player.moving, false);
});

/**
 * 検証用の開けた地図（12列×6行、歩道。プレイヤーの出発点 @ を1つ含む）。
 * @returns {Readonly<object>} 地図
 */
function openMap() {
  return parseTownMap([',,,,,,,,,,,,', ',,,,,,,,,,,,', ',,,,,,,,,,,,', ',,,,@,,,,,,,', ',,,,,,,,,,,,', ',,,,,,,,,,,,']);
}

/**
 * 開けた地図に NPC を1人作り、プレイヤーの右の見せられる距離に置く（プレイヤーは右向き）。
 * @returns {object} 街の状態
 */
function townWithNeighbor() {
  const town = createTown({ seed: 5, npcCount: 1, map: openMap() });
  const npc = town.people[1];
  npc.x = town.player.x + COIN.showRangeDots / 4;
  npc.y = town.player.y;
  town.player.facing = 'right';
  return town;
}

/**
 * 見せて受けられ、戦闘の材料を取り出した街を作る。
 * @returns {{ town: object, npc: object, fight: object }} 街・相手・戦闘の材料
 */
function townInFight() {
  const town = townWithNeighbor();
  const npc = town.people[1];
  playerPresentCoin(town);
  const ticks = Math.ceil(COIN.decideMs / DT) + 1;
  for (let i = 0; i < ticks; i += 1) stepTown(town, NONE, DT);
  const fight = beginPlayerFight(town);
  return { town, npc, fight };
}

/**
 * 街の中のオファーの並びを (from の id, to の id, phase) の配列にする。
 * @param {object} town 街の状態
 * @returns {Array<[number, number, string]>} オファーの並び
 */
function offerList(town) {
  return town.exchange.offers.map((o) => [o.from.id, o.to.id, o.phase]);
}

test('createTown: 全員が所持コイン・満タンの HP とスタミナを持ち、プレイヤーは playerStats、NPC は stats と style を持つ。同じ種なら同じ', () => {
  const town = createTown({ seed: 11 });
  for (const p of town.people) {
    assert.equal(p.coins, COIN.startCoins);
    assert.equal(p.hp, p.stats.maxHp);
    assert.equal(p.stamina, p.stats.maxStamina);
  }
  assert.deepEqual(town.player.stats, playerStats());
  for (const p of town.people.slice(1)) {
    assert.ok(p.stats);
    assert.ok(p.style);
  }
  const other = createTown({ seed: 11 });
  town.people.slice(1).forEach((p, i) => {
    assert.deepEqual(p.stats, other.people[i + 1].stats);
    assert.deepEqual(p.style, other.people[i + 1].style);
  });
});

test('playerPresentCoin → stepTown: 見せた NPC が止まったまま受けて、beginPlayerFight が戦闘の材料を一度だけ返す', () => {
  const town = townWithNeighbor();
  const npc = town.people[1];
  const x0 = npc.x;
  const y0 = npc.y;
  playerPresentCoin(town);
  assert.ok(town.exchange.offers.length === 1);
  const ticks = Math.ceil(COIN.decideMs / DT) + 1;
  for (let i = 0; i < ticks; i += 1) {
    stepTown(town, NONE, DT);
    assert.equal(npc.x, x0);
    assert.equal(npc.y, y0);
  }
  const fight = beginPlayerFight(town);
  assert.ok(fight);
  assert.equal(fight.opponent, npc);
  assert.deepEqual(fight.setup.fighters[0].stats, town.player.stats);
  assert.deepEqual(fight.setup.fighters[1].stats, npc.stats);
  assert.equal(fight.setup.npcStyle, npc.style);
  assert.deepEqual(fight.setup.looks, [0, npc.look]);
  assert.equal(beginPlayerFight(town), null);
});

test('endPlayerFight: winner 0 でプレイヤー +1・NPC −1、1 で逆、null で増減なし。HP・スタミナは書き戻さない', () => {
  const cases = [
    [0, 1, -1],
    [1, -1, 1],
    [null, 0, 0],
  ];
  for (const [winner, playerDelta, npcDelta] of cases) {
    const { town, npc } = townInFight();
    const hp = [town.player.hp, npc.hp];
    const stamina = [town.player.stamina, npc.stamina];
    endPlayerFight(town, {
      winner,
      reason: 'ko',
      fighters: [
        { hp: 1, stamina: 2 },
        { hp: 3, stamina: 4 },
      ],
    });
    assert.equal(town.player.coins, COIN.startCoins + playerDelta, `winner ${winner}`);
    assert.equal(npc.coins, COIN.startCoins + npcDelta, `winner ${winner}`);
    assert.deepEqual([town.player.hp, npc.hp], hp);
    assert.deepEqual([town.player.stamina, npc.stamina], stamina);
    assert.equal(town.exchange.offers.length, 0);
  }
});

test('街で NPC が見せてくる流れ: 同じ種なら毎ティックのオファーと位置が同じで、少なくとも1回オファーができ、断った NPC はしばらく見せてこない', () => {
  const make = () => {
    const town = createTown({ seed: 21, npcCount: 4, map: openMap() });
    town.people.slice(1).forEach((p, i) => {
      p.x = town.player.x + 10 + i * 6;
      p.y = town.player.y;
    });
    return town;
  };
  const a = make();
  const b = make();
  let made = false;
  const ticks = Math.round((120 * 1000) / DT);
  for (let t = 0; t < ticks; t += 1) {
    stepTown(a, NONE, DT);
    stepTown(b, NONE, DT);
    assert.deepEqual(offerList(a), offerList(b), `tick ${t}`);
    assert.deepEqual(positions(a), positions(b), `tick ${t}`);
    if (a.exchange.offers.length > 0) made = true;
  }
  assert.ok(made, 'オファーができない');

  const town = make();
  let challenger = null;
  for (let t = 0; t < ticks && challenger === null; t += 1) {
    stepTown(town, NONE, DT);
    const offer = askedBy(town.exchange, town.player);
    if (offer) challenger = offer.from;
  }
  assert.ok(challenger, '見せてこない');
  playerRefuseCoin(town);
  const until = Math.floor((COIN.refuseCooldownMs - 500) / DT);
  for (let t = 0; t < until; t += 1) {
    stepTown(town, NONE, DT);
    for (const o of town.exchange.offers) {
      if (o.phase === 'declined') continue; // 断った印の間のオファーは残る
      assert.ok(!(o.from === challenger && o.to === town.player), `tick ${t}`);
    }
  }
});
