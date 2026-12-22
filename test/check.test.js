/**
 * 責務: 決まりの検査（tools/check.mjs の表 RULES と、oz/tools/ が足す標準の決まり）のうち、層の地図・index.html の参照・責務の持ち主・テストのグローバルの決まりと、
 * 標準の決まりが足されていることが、違反を出す・出さないを確かめる。
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkFiles } from '../tools/check.mjs';

/** テスト用のファイルの先頭に付ける責務定義。 */
const HEAD = '/** 責務: テスト用。 */\n';

/**
 * メモリ上のファイルの集まりを検査し、指定した決まりの名前の違反だけを返す。
 * @param {Array<{path: string, text: string}>} files 検査するファイル
 * @param {string} rule 絞る決まりの名前
 * @returns {Array<{path: string, line: number, rule: string, message: string}>} 違反の一覧
 */
function violations(files, rule) {
  return checkFiles(files).filter((v) => v.rule === rule);
}

/**
 * JS ファイル1つ（先頭に責務定義を付ける）を検査し、指定した決まりの名前の違反の数を返す。
 * @param {string} path ファイルのパス
 * @param {string} body 先頭の責務定義より後の中身
 * @param {string} rule 絞る決まりの名前
 * @returns {number} 違反の数
 */
function count(path, body, rule) {
  return violations([{ path, text: HEAD + body }], rule).length;
}

/**
 * index.html（先頭に責務定義を付ける）を検査し、`importの向き` の違反の数を返す。
 * @param {string} body 先頭の責務定義より後の中身
 * @returns {number} 違反の数
 */
function htmlCount(body) {
  return violations([{ path: 'index.html', text: `<!-- 責務: テスト用。 -->\n${body}` }], 'importの向き').length;
}

/** import の向きの決まりの名前。 */
const DEP = 'importの向き';
/** 責務の持ち主の決まりの名前。 */
const OWNER = '責務の持ち主';

test('importの向き: js/main.js', () => {
  assert.equal(count('js/main.js', "import './scenes/a.js';\n", DEP), 0);
  assert.equal(count('js/main.js', "import { Engine } from 'oz';\n", DEP), 0);
  assert.equal(count('js/main.js', "import './rules/a.js';\n", DEP), 1);
  assert.equal(count('js/main.js', "import './keymap.js';\n", DEP), 1);
});

test('importの向き: js/scenes/', () => {
  assert.equal(count('js/scenes/a.js', "import '../rules/a.js';\n", DEP), 0);
  assert.equal(count('js/scenes/a.js', "import '../keymap.js';\n", DEP), 0);
  assert.equal(count('js/scenes/a.js', "import 'assets/x.js';\n", DEP), 0);
  assert.equal(count('js/scenes/a.js', "import '../../oz/src/Engine.js';\n", DEP), 1);
});

test('importの向き: js/view/', () => {
  assert.equal(count('js/view/a.js', "import '../scenes/a.js';\n", DEP), 1);
  assert.equal(count('js/view/a.js', "import '../keymap.js';\n", DEP), 1);
  assert.equal(count('js/view/a.js', "import '../names.js';\n", DEP), 0);
});

test('importの向き: js/rules/', () => {
  assert.equal(count('js/rules/a.js', "import '../tuning.js';\n", DEP), 0);
  assert.equal(count('js/rules/a.js', "import { Engine } from 'oz';\n", DEP), 1);
  assert.equal(count('js/rules/a.js', "import '../names.js';\n", DEP), 1);
});

test('importの向き: 置き場のファイルと層の地図に無いファイルは何も import できない', () => {
  for (const path of ['js/tuning.js', 'js/names.js', 'js/keymap.js', 'js/other.js']) {
    assert.equal(count(path, "import './rules/a.js';\n", DEP), 1, path);
  }
});

test('importの向き: test/', () => {
  assert.equal(count('test/a.test.js', "import '../js/rules/a.js';\n", DEP), 0);
  assert.equal(count('test/a.test.js', "import '../js/view/a.js';\n", DEP), 0);
  assert.equal(count('test/a.test.js', "import '../tools/check.mjs';\n", DEP), 0);
  assert.equal(count('test/a.test.js', "import 'node:test';\n", DEP), 0);
  assert.equal(count('test/a.test.js', "import '../oz/src/X.js';\n", DEP), 1);
  assert.equal(count('test/a.test.js', "import '../js/scenes/a.js';\n", DEP), 1);
});

test('index.html が読んでよい範囲: 許可の中', () => {
  assert.equal(htmlCount('<script type="module" src="./js/main.js"></script>\n'), 0);
  assert.equal(htmlCount('<link rel="icon" href="./assets/icon/a.png">\n'), 0);
  assert.equal(htmlCount('<script type="importmap">{"imports":{"oz":"./oz/index.js","assets/":"./assets/"}}</script>\n'), 0);
  assert.equal(htmlCount('<script src="https://example.com/a.js"></script>\n'), 0);
});

test('index.html が読んでよい範囲: 許可の外', () => {
  assert.equal(htmlCount('<script type="module" src="./js/scenes/x.js"></script>\n'), 1);
  assert.equal(htmlCount('<script type="module" src="./test/a.js"></script>\n'), 1);
  assert.equal(htmlCount('<script type="module" src="./tools/check.mjs"></script>\n'), 1);
  assert.equal(htmlCount('<script type="importmap">{"imports":{"x":"./js/rules/a.js"}}</script>\n'), 1);
  assert.equal(htmlCount('<script type="module" src="./js/names.js"></script>\n'), 1);
  assert.equal(htmlCount('<script type="module" src="./_doc/a.js"></script>\n'), 1);
  for (const ref of ['./js/other.js', './README.md', './other/a.js', './oz/src/Engine.js']) {
    assert.equal(htmlCount(`<script type="module" src="${ref}"></script>\n`), 1, ref);
  }
});

test('責務の持ち主: 乱数', () => {
  assert.equal(count('js/scenes/a.js', 'const a = Math.random();\n', OWNER), 1);
  assert.equal(count('js/rules/rng.js', 'const a = Math.random();\n', OWNER), 0);
  assert.equal(count('js/scenes/a.js', "const a = 'Math.random()';\n", OWNER), 0);
  assert.equal(count('js/scenes/a.js', '// Math.random()\n', OWNER), 0);
});

test('責務の持ち主: URL の読み取り', () => {
  assert.equal(count('js/scenes/a.js', 'const a = location.search;\n', OWNER), 1);
  assert.equal(count('js/main.js', 'const a = location.search;\n', OWNER), 0);
  assert.equal(count('js/scenes/a.js', 'const a = new URLSearchParams(x);\n', OWNER), 1);
  assert.equal(count('js/main.js', 'const a = new URLSearchParams(x);\n', OWNER), 0);
});

test('責務の持ち主: キーコード', () => {
  for (const code of ['KeyA', 'ArrowLeft', 'Enter']) {
    assert.equal(count('js/scenes/a.js', `const a = '${code}';\n`, OWNER), 1, code);
  }
  assert.equal(count('js/view/a.js', "const a = 'KeyA';\n", OWNER), 1);
  assert.equal(count('js/rules/a.js', "const a = 'KeyA';\n", OWNER), 1);
  assert.equal(count('js/keymap.js', "const a = 'KeyA';\n", OWNER), 0);
  assert.equal(count('js/scenes/a.js', "const a = 'Keyboard';\n", OWNER), 0);
  assert.equal(count('js/scenes/a.js', "// 'KeyA'\n", OWNER), 0);
  assert.equal(count('test/a.test.js', "const a = 'KeyA';\n", OWNER), 0);
});

test('責務の持ち主: 名前の値', () => {
  const names = { path: 'js/names.js', text: `${HEAD}export const LAYERS = { main: 'main' };\n` };
  assert.equal(violations([names, { path: 'js/scenes/a.js', text: `${HEAD}const a = 'main';\n` }], OWNER).length, 1);
  assert.equal(violations([names, { path: 'js/scenes/a.js', text: `${HEAD}const a = LAYERS.main;\n` }], OWNER).length, 0);
});

test('テストのグローバル', () => {
  assert.equal(count('test/a.test.js', 'globalThis.foo = 1;\n', 'テストのグローバル'), 1);
  assert.equal(count('test/a.test.js', 'globalThis.window = {};\n', 'テストのグローバル'), 0);
  assert.equal(count('test/a.test.js', 'const a = globalThis.foo;\n', 'テストのグローバル'), 0);
  assert.equal(count('js/scenes/a.js', 'globalThis.foo = 1;\n', 'テストのグローバル'), 0);
});

test('標準の決まり: js/ の語はそれぞれの決まりの名前で1件', () => {
  assert.equal(count('js/scenes/a.js', 'const a = localStorage;\n', OWNER), 1);
  assert.equal(count('js/scenes/a.js', 'const a = new AudioContext();\n', OWNER), 1);
  assert.equal(count('js/scenes/a.js', 'const a = Date.now();\n', '時間の取得'), 1);
  assert.equal(count('js/scenes/a.js', 'x.addEventListener("a", f);\n', '利用側の基礎処理'), 1);
  assert.equal(count('js/scenes/a.js', 'window.x = 1;\n', 'windowへの追加'), 1);
});

test('標準の決まり: Storage・Sound の使用は違反にならず、test/ の localStorage は対象外', () => {
  assert.equal(count('js/scenes/a.js', 'Storage.save(1);\n', OWNER), 0);
  assert.equal(count('js/scenes/a.js', 'Sound.bgmVolume = 0;\n', OWNER), 0);
  assert.equal(count('test/a.test.js', 'const a = localStorage;\n', OWNER), 0);
});

test('標準の決まり: js/ からエンジンの入口以外の import は importの向き で1件', () => {
  for (const spec of ['../../oz/src/Engine.js', '../../oz/tools/checkGame.mjs', 'three', 'oz/three']) {
    assert.equal(count('js/scenes/a.js', `import '${spec}';\n`, DEP), 1, spec);
  }
  assert.equal(count('js/rules/a.js', `import 'three';\n`, DEP), 1);
});

test('標準の決まり: index.html から oz/tools/ の参照は1件', () => {
  assert.equal(htmlCount('<script type="module" src="./oz/tools/checkGame.mjs"></script>\n'), 1);
});
