/** 責務: NPC の名前（js/rules/npcNames.js）の長さ・文字・重ならないこと・乱数による再現を確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { rollNpcNames } from '../js/rules/npcNames.js';
import { createRng } from '../js/rules/rng.js';
import { NPC_NAME } from '../js/tuning.js';

test('20人分が付き、重ならない', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const names = rollNpcNames(createRng(seed), 20);
    assert.equal(names.length, 20);
    assert.equal(new Set(names).size, 20);
  }
});

test('各名前はカタカナで文字数の範囲内、頭と、ン・ーの直後は ン・ー でない', () => {
  for (let seed = 1; seed <= 30; seed++) {
    for (const name of rollNpcNames(createRng(seed), 20)) {
      assert.match(name, /^[ァ-ヶンー]+$/);
      assert.ok(name.length >= NPC_NAME.minChars && name.length <= NPC_NAME.maxChars, name);
      assert.ok(!'ンー'.includes(name[0]), name);
      assert.ok(!/[ンー][ンー]/.test(name), name);
    }
  }
});

test('同じ種なら同じ名前、違う種なら違う並び', () => {
  assert.deepEqual(rollNpcNames(createRng(7), 20), rollNpcNames(createRng(7), 20));
  assert.notDeepEqual(rollNpcNames(createRng(7), 20), rollNpcNames(createRng(8), 20));
});

test('重ならない名前が作れないときは Error を投げる', () => {
  // 2文字の名前は約4,600種しかないので、多く求めると重なりによる引き直しが maxTries を超える。
  assert.throws(() => rollNpcNames(createRng(1), 100000), Error);
});
