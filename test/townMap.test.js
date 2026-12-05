/** 責務: 街の地図（js/rules/townMap.js）の読み取り・大きさ・通れる所・形の検証を確かめる。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { TOWN_MAP, parseTownMap } from '../js/rules/townMap.js';

/**
 * 検証用の小さな地図の行（上に歩道の行、建物は屋根2行・壁2行、扉の下は歩道）。
 * @returns {string[]} 文字の並び
 */
function smallRows() {
  return [
    ',,,,,,,,,',
    ',,ddd,,,,',
    ',,ddd,,,,',
    ',,DDD,,,,',
    ',,D1D,,,,',
    ',,,,,,@,,',
    ',,,,,,,,,',
  ];
}

test('本番の地図が読め、60×34マス・960×544ドット', () => {
  assert.equal(TOWN_MAP.cols, 60);
  assert.equal(TOWN_MAP.rows, 34);
  assert.equal(TOWN_MAP.widthDots, 960);
  assert.equal(TOWN_MAP.heightDots, 544);
});

test('ダイナーとモーテルの入口があり通れる', () => {
  for (const kind of ['diner', 'motel']) {
    const e = TOWN_MAP.entrances[kind];
    assert.ok(e, kind);
    assert.equal(TOWN_MAP.isSolidTile(e.col, e.row), false);
    assert.equal(e.x, e.col * 16 + 8);
    assert.equal(e.y, (e.row + 1) * 16);
    assert.equal(TOWN_MAP.tileAt(e.col, e.row - 1).part, 'door');
  }
});

test('始めの位置が通れる', () => {
  const p = TOWN_MAP.playerStart;
  const col = Math.floor(p.x / 16);
  const row = Math.floor((p.y - 1) / 16);
  assert.equal(TOWN_MAP.isSolidTile(col, row), false);
});

test('建物の裏の帯は通れ、その下の屋根・壁・置き物・街の外は通れない', () => {
  const map = parseTownMap(smallRows());
  assert.equal(map.isSolidTile(2, 1), false); // 帯
  assert.equal(map.isSolidTile(3, 1), false);
  assert.equal(map.isSolidTile(2, 2), true); // 屋根の2行目
  assert.equal(map.isSolidTile(2, 3), true); // 壁
  assert.equal(map.isSolidTile(3, 4), true); // 扉
  assert.equal(map.isSolidTile(-1, 0), true);
  assert.equal(map.isSolidTile(0, -1), true);
  assert.equal(map.isSolidTile(9, 0), true);
  assert.equal(map.isSolidTile(0, 7), true);
  const props = parseTownMap([',u,T,i,@']);
  for (const col of [1, 3, 5]) assert.equal(props.isSolidTile(col, 0), true);
  assert.equal(props.isSolidTile(0, 0), false);
});

test('本番の地図の通れるマスはすべてつながっている', () => {
  const seen = new Set();
  const start = { col: Math.floor(TOWN_MAP.playerStart.x / 16), row: Math.floor((TOWN_MAP.playerStart.y - 1) / 16) };
  const stack = [start];
  seen.add(`${start.col},${start.row}`);
  while (stack.length > 0) {
    const { col, row } = stack.pop();
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const c = col + dc;
      const r = row + dr;
      if (!seen.has(`${c},${r}`) && !TOWN_MAP.isSolidTile(c, r)) {
        seen.add(`${c},${r}`);
        stack.push({ col: c, row: r });
      }
    }
  }
  let walkable = 0;
  for (let r = 0; r < TOWN_MAP.rows; r += 1) {
    for (let c = 0; c < TOWN_MAP.cols; c += 1) if (!TOWN_MAP.isSolidTile(c, r)) walkable += 1;
  }
  assert.equal(seen.size, walkable);
});

test('本番の地図に、ダイナー・モーテル以外の建物が4棟以上ある', () => {
  let roofsTopLeft = 0;
  for (let r = 0; r < TOWN_MAP.rows; r += 1) {
    for (let c = 0; c < TOWN_MAP.cols; c += 1) {
      const t = TOWN_MAP.tileAt(c, r);
      const left = TOWN_MAP.tileAt(c - 1, r);
      const up = TOWN_MAP.tileAt(c, r - 1);
      if (t.building === 'shop' && t.part === 'roof' && !(left && left.building === 'shop') && !(up && up.building === 'shop')) {
        roofsTopLeft += 1;
      }
    }
  }
  assert.ok(roofsTopLeft >= 4);
});

test('行の長さ違い・知らない文字・@ が無い・@ が複数のとき Error', () => {
  assert.throws(() => parseTownMap([',,,@', ',,']), Error);
  assert.throws(() => parseTownMap([',,?@']), Error);
  assert.throws(() => parseTownMap([',,,,']), Error);
  assert.throws(() => parseTownMap([',@@,']), Error);
});

test('建物の形が決まりを破っていると Error', () => {
  assert.throws(() => parseTownMap([',ddd,', ',DDD,', ',D1D,', ',,@,,']), Error); // 屋根が1行
  assert.throws(() => parseTownMap([',ddd,', ',ddd,', ',D1D,', ',,@,,']), Error); // 壁が1行
  assert.throws(() => parseTownMap([',ddd,', ',ddd,', ',DDD,', ',DDD,', ',,@,,']), Error); // 扉が無い
  assert.throws(() => parseTownMap([',ddd,', ',ddd,', ',DDD,', ',D1D,', ',uuu,', '@,,,,']), Error); // 入口が通れない
});
